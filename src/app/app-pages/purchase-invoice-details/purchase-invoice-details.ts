import { CommonModule } from '@angular/common';
import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { PurchaseInvoiceService } from '../../services/purchase-invoice.service';
import Swal from 'sweetalert2';

@Component({
    selector: 'app-purchase-invoice-details',
    standalone: true,
    imports: [CommonModule, RouterModule, HttpClientModule],
    templateUrl: './purchase-invoice-details.html',
    styleUrl: './purchase-invoice-details.scss'
})
export class PurchaseInvoiceDetailsComponent implements OnInit {

    private route = inject(ActivatedRoute);
    private router = inject(Router);
    private purchaseInvoiceService = inject(PurchaseInvoiceService);

    invoiceId = signal<string>('');

    // Query to fetch details
    detailsQuery = injectQuery(() => ({
        queryKey: ['purchase-invoice', this.invoiceId()],
        queryFn: async () => {
            if (!this.invoiceId()) return null;
            return lastValueFrom(this.purchaseInvoiceService.getPurchaseInvoiceById(this.invoiceId()));
        },
        enabled: !!this.invoiceId()
    }));

    invoiceData = computed(() => this.detailsQuery.data()?.data || null);
    loading = computed(() => this.detailsQuery.isPending());
    error = computed(() => this.detailsQuery.error());

    // Signal for creating Payment Entry loading state
    creatingPayment = signal(false);
    paymentCreationError = signal<string | null>(null);

    constructor() {
        this.route.paramMap.subscribe(params => {
            const id = params.get('id');
            if (id) {
                this.invoiceId.set(id);
            }
        });
    }

    ngOnInit(): void {
    }

    createPaymentEntry() {
        if (!this.invoiceId() || this.creatingPayment()) return;

        if (!confirm('Are you sure you want to create a Payment Entry for this invoice?')) {
            return;
        }

        this.creatingPayment.set(true);
        this.paymentCreationError.set(null);

        this.purchaseInvoiceService.createPaymentEntry(this.invoiceId())
            .subscribe({
                next: (response) => {
                    this.creatingPayment.set(false);
                    console.log('Payment Entry Creation Response:', response);

                    // Helper to extract Name/ID from an object
                    const getName = (obj: any) => obj?.name || obj?.id || obj?.message || obj?.payment_entry;

                    let paymentId = 'Unknown ID';

                    if (response.message) {
                        if (typeof response.message === 'string') {
                            paymentId = response.message;
                        } else if (Array.isArray(response.message) && response.message.length > 0) {
                            paymentId = getName(response.message[0]) || JSON.stringify(response.message[0]);
                        } else if (typeof response.message === 'object') {
                            paymentId = getName(response.message) || JSON.stringify(response.message);
                        }
                    } else if (response.data) {
                        if (typeof response.data === 'string') {
                            paymentId = response.data;
                        } else if (typeof response.data === 'object') {
                            paymentId = getName(response.data) || JSON.stringify(response.data);
                        }
                    }

                    if (paymentId.length > 100) {
                        console.warn('Payment ID is long:', paymentId);
                    }

                    Swal.fire({
                        icon: 'success',
                        title: 'Payment Entry Created!',
                        html: `
              <div class="d-flex flex-column align-items-center">
                <p class="text-muted fs-6 mb-0">
                  Payment Entry <strong>${paymentId}</strong> created successfully.
                </p>
              </div>
            `,
                        confirmButtonText: 'OK',
                        confirmButtonColor: '#0d6efd'
                    }).then(() => {
                        // Refresh details
                        this.detailsQuery.refetch();
                    });
                },
                error: (err) => {
                    this.creatingPayment.set(false);
                    console.error('Error creating payment entry:', err);

                    let errorMsg = 'Failed to create Payment Entry.';
                    if (err.error && err.error._server_messages) {
                        try {
                            const messages = JSON.parse(err.error._server_messages);
                            const message = JSON.parse(messages[0]);
                            errorMsg = message.message || errorMsg;
                        } catch (e) { }
                    } else if (err.error && err.error.message) {
                        errorMsg = err.error.message;
                    }

                    this.paymentCreationError.set(errorMsg);
                    Swal.fire({
                        icon: 'error',
                        title: 'Creation Failed',
                        text: errorMsg
                    });
                }
            });
    }

    // Helper to check if Payment Entry can be created
    canCreatePayment(): boolean {
        const data = this.invoiceData();
        if (!data) return false;

        // Only allow if status is Unpaid
        // Also ensuring it's submitted (docstatus 1) just in case
        return data.docstatus === 1 && data.status === 'Unpaid';
    }
}
