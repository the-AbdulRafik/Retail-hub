import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ProductFilters } from '../../models/product.model';
import { ProductService } from '../../services/product.service';
import { CustomerHome } from './customer-home';

describe('CustomerHome', () => {
  let fixture: ComponentFixture<CustomerHome>;
  let requestedSearches: string[];
  let requestedFilters: ProductFilters[];

  beforeEach(async () => {
    requestedSearches = [];
    requestedFilters = [];
    const productService = {
      getCategories: () => of([]),
      getBrands: () => of([]),
      getProducts: (filters: ProductFilters) => {
        requestedSearches.push(filters.search ?? '');
        requestedFilters.push(filters);
        return of({
          items: [],
          currentPage: filters.page,
          pageSize: filters.pageSize,
          totalCount: 0,
          totalPages: 0,
          hasPreviousPage: false,
          hasNextPage: false,
        });
      },
    };

    await TestBed.configureTestingModule({
      imports: [CustomerHome],
      providers: [provideRouter([]), { provide: ProductService, useValue: productService }],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerHome);
    fixture.detectChanges();
  });

  it('cancels pending searches when clearing or resetting the search', async () => {
    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;

    input.value = 'stale clear query';
    input.dispatchEvent(new Event('input'));
    fixture.componentInstance.clearSearch();
    fixture.detectChanges();

    await new Promise((resolve) => setTimeout(resolve, 400));

    input.value = 'stale reset query';
    input.dispatchEvent(new Event('input'));
    fixture.componentInstance.resetFilters();
    fixture.detectChanges();

    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(fixture.componentInstance.searchTerm()).toBe('');
    expect(requestedSearches).not.toContain('stale clear query');
    expect(requestedSearches).not.toContain('stale reset query');
  });

  it('labels the storefront search input accessibly', () => {
    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;

    expect(input.getAttribute('aria-label')).toBe('Search products');
  });

  it('applies valid price bounds alongside existing catalog filters', () => {
    const component = fixture.componentInstance;
    component.searchTerm.set('bread');
    component.selectedBrand.set(4);
    component.selectCategory(2);
    component.minPriceInput.set('1.50');
    component.maxPriceInput.set('12');

    component.applyPriceFilter();

    expect(requestedFilters.at(-1)).toMatchObject({
      search: 'bread',
      categoryId: 2,
      brandId: 4,
      minPrice: 1.5,
      maxPrice: 12,
      page: 1,
    });
    expect(component.priceFilterError()).toBe('');
  });

  it('rejects negative values and minimum prices greater than maximum prices', () => {
    const component = fixture.componentInstance;
    const initialRequestCount = requestedFilters.length;

    component.minPriceInput.set('-1');
    component.applyPriceFilter();

    expect(component.priceFilterError()).toBe('Prices must be between 0 and 999999.99.');

    component.minPriceInput.set('10');
    component.maxPriceInput.set('5');
    component.applyPriceFilter();

    expect(component.priceFilterError()).toBe('Minimum price must not exceed maximum price.');
    expect(requestedFilters).toHaveLength(initialRequestCount);
  });

  it('loads products automatically on initialization and resets the sort dropdown', () => {
    expect(requestedFilters.length).toBeGreaterThanOrEqual(1);
    expect(fixture.componentInstance.loading()).toBe(false);

    const sortSelect = fixture.nativeElement.querySelector(
      '.filter-bar select[value], .filter-bar label:nth-of-type(4) select'
    ) as HTMLSelectElement | null;
    const selects = fixture.nativeElement.querySelectorAll('.filter-bar select') as NodeListOf<HTMLSelectElement>;
    const activeSortSelect = sortSelect ?? selects[1];
    activeSortSelect.value = 'price:desc';
    activeSortSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.sortBy()).toBe('price');
    expect(fixture.componentInstance.sortOrder()).toBe('desc');

    fixture.componentInstance.resetFilters();
    fixture.detectChanges();

    expect(fixture.componentInstance.sortBy()).toBe('name');
    expect(fixture.componentInstance.sortOrder()).toBe('asc');
    expect(activeSortSelect.value).toBe('name:asc');
  });

  it('filters products by selected category and brand, resetting to page 1', () => {
    const component = fixture.componentInstance;
    component.page.set(3);

    component.selectCategory(5);
    expect(component.selectedCategory()).toBe(5);
    expect(component.page()).toBe(1);
    expect(requestedFilters.at(-1)?.categoryId).toBe(5);

    const event = { target: { value: '2' } } as unknown as Event;
    component.selectBrand(event);
    expect(component.selectedBrand()).toBe(2);
    expect(component.page()).toBe(1);
    expect(requestedFilters.at(-1)?.brandId).toBe(2);

    component.selectCategory(null);
    expect(component.selectedCategory()).toBeNull();
    expect(requestedFilters.at(-1)?.categoryId).toBeUndefined();
  });

  it('toggles in-stock only filter and reflects in request filters', () => {
    const component = fixture.componentInstance;
    const event = { target: { checked: true } } as unknown as Event;

    component.toggleInStock(event);
    expect(component.inStockOnly()).toBe(true);
    expect(requestedFilters.at(-1)?.inStockOnly).toBe(true);

    const uncheckEvent = { target: { checked: false } } as unknown as Event;
    component.toggleInStock(uncheckEvent);
    expect(component.inStockOnly()).toBe(false);
    expect(requestedFilters.at(-1)?.inStockOnly).toBe(false);
  });

  it('displays empty state message when product list is empty', () => {
    fixture.componentInstance.products.set([]);
    fixture.detectChanges();

    const emptyContainer = fixture.nativeElement.querySelector('.empty-state');
    expect(emptyContainer).toBeTruthy();
    expect(emptyContainer.textContent).toContain('No products found');
  });
});
