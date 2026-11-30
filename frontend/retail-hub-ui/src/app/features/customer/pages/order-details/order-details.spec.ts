import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { OrderResponse } from '../../models/order.model';
import { OrderService } from '../../services/order.service';
import { OrderDetails } from './order-details';

describe('OrderDetails', () => {
  let fixture: ComponentFixture<OrderDetails>;
  let component: OrderDetails;
  let requestedId: number | null = null;

  const mockOrder: OrderResponse = {
    id: 101,
    orderNumber: 'ORD-20261130-101',
    userId: 'cust-1',
    customerName: 'Alice Customer',
    totalAmount: 145.0,
    status: 'Preparing',
    createdAt: '2026-11-30T10:00:00Z',
    items: [
      {
        id: 1,
        productId: 10,
        productName: 'Fresh Strawberries',
        packagingDetails: '500g box',
        quantity: 2,
        unitPrice: 72.5,
        lineTotal: 145.0,
      },
    ],
  };

  beforeEach(async () => {
    requestedId = null;
    const mockOrderService = {
      getOrderById: (id: number) => {
        requestedId = id;
        return of(mockOrder);
      },
    };

    await TestBed.configureTestingModule({
      imports: [OrderDetails],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '101' })),
            snapshot: { paramMap: convertToParamMap({ id: '101' }) },
          },
        },
        { provide: OrderService, useValue: mockOrderService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OrderDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads order details based on route parameter', () => {
    expect(requestedId).toBe(101);
    expect(component.order()?.orderNumber).toBe('ORD-20261130-101');
    expect(component.loading()).toBe(false);

    const title = fixture.nativeElement.querySelector('h1');
    expect(title.textContent).toContain('ORD-20261130-101');
  });

  it('computes status tracking index correctly for Preparing status', () => {
    // TRACKED_STATUSES: ['Pending', 'Confirmed', 'Preparing', 'OutForDelivery', 'Delivered']
    // Preparing is index 2
    expect(component.statusIndex()).toBe(2);
    expect(component.isReached(0)).toBe(true); // Pending reached
    expect(component.isReached(1)).toBe(true); // Confirmed reached
    expect(component.isReached(2)).toBe(true); // Preparing reached
    expect(component.isCurrent(2)).toBe(true); // Preparing is current
    expect(component.isReached(3)).toBe(false); // OutForDelivery not reached
    expect(component.isCurrent(3)).toBe(false);
  });

  it('formats OutForDelivery status label for display', () => {
    expect(component.statusLabel('OutForDelivery')).toBe('Out for delivery');
    expect(component.statusLabel('Delivered')).toBe('Delivered');
  });

  it('renders order line items with product info, quantity, and line total', () => {
    const itemElement = fixture.nativeElement.querySelector('.order-item');
    expect(itemElement).toBeTruthy();
    expect(itemElement.textContent).toContain('Fresh Strawberries');
    expect(itemElement.textContent).toContain('500g box');
    expect(itemElement.textContent).toContain('145.00');
  });

  it('displays cancelled state when order status is Cancelled', () => {
    component.order.set({
      ...mockOrder,
      status: 'Cancelled',
    });
    fixture.detectChanges();

    expect(component.statusIndex()).toBe(-1);
    const cancelledText = fixture.nativeElement.querySelector('.cancelled-status');
    expect(cancelledText).toBeTruthy();
    expect(cancelledText.textContent).toContain('This order is cancelled.');
  });

  it('triggers retry request on user action', () => {
    requestedId = null;
    component.retry();
    expect(requestedId).toBe(101);
  });
});
