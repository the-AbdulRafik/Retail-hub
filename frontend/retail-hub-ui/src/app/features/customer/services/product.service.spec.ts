import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../../core/config/api.config';
import { ProductFilters } from '../models/product.model';
import { ProductService } from './product.service';

describe('ProductService', () => {
  let service: ProductService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://localhost:5266/api' },
      ],
    });

    service = TestBed.inject(ProductService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('queries products with complete filtering and pagination parameters', () => {
    const filters: ProductFilters = {
      page: 1,
      pageSize: 12,
      search: ' Apple ',
      categoryId: 3,
      brandId: 5,
      minPrice: 1.5,
      maxPrice: 100,
      inStockOnly: true,
      sortBy: 'price',
      sortOrder: 'asc',
    };

    service.getProducts(filters).subscribe();

    const request = httpTestingController.expectOne((candidate) => {
      const p = candidate.params;
      return (
        candidate.url === 'http://localhost:5266/api/products' &&
        p.get('page') === '1' &&
        p.get('pageSize') === '12' &&
        p.get('search') === 'Apple' &&
        p.get('categoryId') === '3' &&
        p.get('brandId') === '5' &&
        p.get('minPrice') === '1.5' &&
        p.get('maxPrice') === '100' &&
        p.get('inStockOnly') === 'true' &&
        p.get('sortBy') === 'price' &&
        p.get('sortOrder') === 'asc'
      );
    });

    expect(request.request.method).toBe('GET');
    request.flush({ items: [], totalCount: 0 });
  });

  it('requests single product by id from product endpoint', () => {
    service.getProductById(42).subscribe();

    const request = httpTestingController.expectOne('http://localhost:5266/api/products/42');
    expect(request.request.method).toBe('GET');
    request.flush({});
  });

  it('requests active categories and brands lookup endpoints', () => {
    service.getCategories().subscribe();
    const catReq = httpTestingController.expectOne('http://localhost:5266/api/categories');
    expect(catReq.request.method).toBe('GET');
    catReq.flush([]);

    service.getBrands().subscribe();
    const brandReq = httpTestingController.expectOne('http://localhost:5266/api/brands');
    expect(brandReq.request.method).toBe('GET');
    brandReq.flush([]);
  });
});
