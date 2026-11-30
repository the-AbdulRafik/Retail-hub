import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PaginatedResponse } from '../../../../core/models/pagination.models';
import { OrderResponse } from '../../models/order.model';
import { OrderService } from '../../services/order.service';
import { MyOrders } from './my-orders';

describe('MyOrders', () => {
  let fixture: ComponentFixture<MyOrders>;
  let component: MyOrders;
  let requestedFilters: Array<{ page?: number; pageSize?: number; status?: string; search?: string }>;

  const mockOrdersResponse: PaginatedResponse<OrderResponse> = {
    items: [
      {
        id: 1,
        orderNumber: 'ORD-20261130-001',
        userId: 'cust-1',
        customerName: 'Alice Customer',
        totalAmount: 99.5,
        status: 'Confirmed',
        createdAt: '2026-11-30T10:00:00Z',
        items: [
          {
            id: 10,
            productId: 1,
            productName: 'Organic Apples',
            packagingDetails: '1 kg bag',
            quantity: 2,
            unitPrice: 49.75,
            lineTotal: 99.5,
          },
        ],
      },
    ],
    currentPage: 1,
    pageSize: 10,
    totalCount: 1,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  beforeEach(async () => {
    requestedFilters = [];
    const mockOrderService = {
      getMyOrders: (filters: { page?: number; pageSize?: number; status?: string; search?: string }) => {
        requestedFilters.push(filters);
        return of(mockOrdersResponse);
      },
    };

    await TestBed.configureTestingModule({
      imports: [MyOrders],
      providers: [provideRouter([]), { provide: OrderService, useValue: mockOrderService }],
    }).compileComponents();

    fixture = TestBed.createComponent(MyOrders);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads customer orders on initialization and renders order details', () => {
    expect(requestedFilters.length).toBe(1);
    expect(requestedFilters[0].page).toBe(1);
    expect(component.orders().length).toBe(1);
    expect(component.orders()[0].orderNumber).toBe('ORD-20261130-001');

    const heading = fixture.nativeElement.querySelector('.order-heading h2');
    expect(heading.textContent).toContain('ORD-20261130-001');
  });

  it('filters orders by status and resets to page 1', () => {
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    select.value = 'Preparing';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component.status()).toBe('Preparing');
    expect(component.page()).toBe(1);
    expect(requestedFilters[requestedFilters.length - 1].status).toBe('Preparing');
  });

  it('submits search filter and reloads orders', () => {
    const input = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = 'ORD-20261130';
    input.dispatchEvent(new Event('input'));

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(component.search()).toBe('ORD-20261130');
    expect(requestedFilters[requestedFilters.length - 1].search).toBe('ORD-20261130');
  });
});
