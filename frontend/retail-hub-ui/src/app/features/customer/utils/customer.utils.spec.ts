import { firstValueFrom, of, throwError } from 'rxjs';
import { CartItem } from '../../../core/models/cart.models';
import { Product } from '../models/product.model';
import { ProductService } from '../services/product.service';
import {
  fetchLiveCartValidation,
  normalizeUtcDate,
  roundCurrency,
} from './customer.utils';

describe('CustomerUtils', () => {
  describe('roundCurrency', () => {
    it('rounds numbers to 2 decimal places accurately without floating drift', () => {
      expect(roundCurrency(10.555)).toBe(10.56);
      expect(roundCurrency(10.554)).toBe(10.55);
      expect(roundCurrency(0)).toBe(0);
      expect(roundCurrency(19.99)).toBe(19.99);
    });
  });

  describe('normalizeUtcDate', () => {
    it('appends Z when timestamp lacks explicit timezone offset', () => {
      expect(normalizeUtcDate('2026-11-30T10:00:00')).toBe('2026-11-30T10:00:00Z');
    });

    it('preserves existing Z or timezone offsets', () => {
      expect(normalizeUtcDate('2026-11-30T10:00:00Z')).toBe('2026-11-30T10:00:00Z');
      expect(normalizeUtcDate('2026-11-30T10:00:00+05:30')).toBe('2026-11-30T10:00:00+05:30');
    });
  });

  describe('fetchLiveCartValidation', () => {
    const mockActiveProduct: Product = {
      id: 1,
      name: 'Organic Milk',
      description: 'Fresh milk',
      price: 4.5,
      stockQuantity: 10,
      reorderLevel: 2,
      imageUrl: 'http://example.com/milk.jpg',
      isActive: true,
      categoryId: 1,
      categoryName: 'Dairy',
      brandId: 1,
      brandName: 'FarmFresh',
      packagingType: 'Bottle',
      packagingSize: '1L',
      rowVersion: 'AAAAAAAAB98=',
      createdAt: '2026-11-30T10:00:00Z',
    };

    const mockInactiveProduct: Product = {
      ...mockActiveProduct,
      id: 2,
      isActive: false,
    };

    const mockOutOfStockProduct: Product = {
      ...mockActiveProduct,
      id: 3,
      stockQuantity: 0,
    };

    it('separates available active products from inactive, missing, or out of stock items', async () => {
      const mockProductService = {
        getProductById: (id: number) => {
          if (id === 1) return of(mockActiveProduct);
          if (id === 2) return of(mockInactiveProduct);
          if (id === 3) return of(mockOutOfStockProduct);
          return throwError(() => new Error('Not found'));
        },
      } as unknown as ProductService;

      const items: CartItem[] = [
        { productId: 1, productName: 'Organic Milk', unitPrice: 4.5, quantity: 2, subtotal: 9 },
        { productId: 2, productName: 'Inactive Item', unitPrice: 5, quantity: 1, subtotal: 5 },
        { productId: 3, productName: 'Out of Stock Item', unitPrice: 3, quantity: 1, subtotal: 3 },
        { productId: 4, productName: 'Deleted Item', unitPrice: 2, quantity: 1, subtotal: 2 },
      ];

      const result = await firstValueFrom(fetchLiveCartValidation(mockProductService, items));

      expect(result.liveProducts.has(1)).toBe(true);
      expect(result.liveProducts.get(1)?.name).toBe('Organic Milk');
      expect(result.unavailableProductIds.has(2)).toBe(true);
      expect(result.unavailableProductIds.has(3)).toBe(true);
      expect(result.unavailableProductIds.has(4)).toBe(true);
      expect(result.unavailableProductIds.has(1)).toBe(false);
    });
  });
});
