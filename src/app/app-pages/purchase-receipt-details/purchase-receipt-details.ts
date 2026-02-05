import { CommonModule } from '@angular/common';
import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { PurchaseReceiptService } from '../../services/purchase-receipt.service';
import Swal from 'sweetalert2';

@Component({
    selector: 'app-purchase-receipt-details',
    standalone: true,
    imports: [CommonModule, RouterModule, HttpClientModule],
    templateUrl: './purchase-receipt-details.html',
    styleUrl: './purchase-receipt-details.scss'
})
export class PurchaseReceiptDetailsComponent implements OnInit {

    private route = inject(ActivatedRoute);
    private router = inject(Router);
    private purchaseReceiptService = inject(PurchaseReceiptService);

    receiptId = signal<string>('');

    // Query to fetch details
    detailsQuery = injectQuery(() => ({
        queryKey: ['purchase-receipt', this.receiptId()],
        queryFn: async () => {
            if (!this.receiptId()) return null;
            return lastValueFrom(this.purchaseReceiptService.getPurchaseReceiptById(this.receiptId()));
        },
        enabled: !!this.receiptId()
    }));

    receiptData = computed(() => this.detailsQuery.data()?.data || null);
    loading = computed(() => this.detailsQuery.isPending());
    error = computed(() => this.detailsQuery.error());

    // Signal for creating PI loading state
    creatingInvoice = signal(false);
    invoiceCreationError = signal<string | null>(null);

    constructor() {
        this.route.paramMap.subscribe(params => {
            const id = params.get('id');
            if (id) {
                this.receiptId.set(id);
            }
        });
    }

    ngOnInit(): void {
    }

    createInvoice() {
        if (!this.receiptId() || this.creatingInvoice()) return;

        // Check if PI is already created - although UI should hide/disable button, this is double check
        // ERPNext usually updates status or links. We rely on user info or API response for now.

        if (!confirm('Are you sure you want to create a Purchase Invoice for this receipt?')) {
            return;
        }

        this.creatingInvoice.set(true);
        this.invoiceCreationError.set(null);

        this.purchaseReceiptService.createPurchaseInvoice(this.receiptId())
            .subscribe({
                next: (response) => {
                    this.creatingInvoice.set(false);
                    console.log('PI Creation Response:', response);

                    // Attempt to extract the ID from various possible locations
                    let piId = 'Unknown ID';

                    // Helper to extract Name/ID from an object
                    const getName = (obj: any) => obj?.name || obj?.id || obj?.message || obj?.invoice || obj?.purchase_invoice;

                    if (response.message) {
                        if (typeof response.message === 'string') {
                            piId = response.message;
                        } else if (Array.isArray(response.message) && response.message.length > 0) {
                            piId = getName(response.message[0]) || JSON.stringify(response.message[0]);
                        } else if (typeof response.message === 'object') {
                            piId = getName(response.message) || JSON.stringify(response.message);
                        }
                    } else if (response.data) {
                        if (typeof response.data === 'string') {
                            piId = response.data;
                        } else if (typeof response.data === 'object') {
                            piId = getName(response.data) || JSON.stringify(response.data);
                        }
                    }

                    // Clean up if it's stringified JSON with too much info, just take a substring if it's huge
                    if (piId.length > 100) {
                        // Likely a full object dump, try to regex a pattern if possible or just show generic
                        // But for now, showing the dump helps debug
                        console.warn('PI ID is long, likely an object dump:', piId);
                    }

                    Swal.fire({
                        icon: 'success',
                        title: 'Purchase Invoice Created!',
                        html: `
                          <div class="d-flex flex-column align-items-center">
                            <p class="text-muted fs-6 mb-0">
                              Purchase Invoice <strong>${piId}</strong> created successfully.
                            </p>
                          </div>
                        `,
                        confirmButtonText: 'OK',
                        confirmButtonColor: '#0d6efd'
                    }).then(() => {
                        // Refresh details to show update
                        this.detailsQuery.refetch();
                    });
                },
                error: (err) => {
                    this.creatingInvoice.set(false);
                    console.error('Error creating invoice:', err);

                    let errorMsg = 'Failed to create Purchase Invoice.';
                    if (err.error && err.error._server_messages) {
                        try {
                            const messages = JSON.parse(err.error._server_messages);
                            const message = JSON.parse(messages[0]);
                            errorMsg = message.message || errorMsg;
                        } catch (e) {
                            // ignore parsing error
                        }
                    } else if (err.error && err.error.message) {
                        errorMsg = err.error.message;
                    }

                    this.invoiceCreationError.set(errorMsg);
                    Swal.fire({
                        icon: 'error',
                        title: 'Creation Failed',
                        text: errorMsg
                    });
                }
            });
    }

    // Helper to check if PI can be created
    canCreateInvoice(): boolean {
        const data = this.receiptData();
        if (!data) return false;

        // Only allow creating Purchase Invoice if status is 'To Bill'
        return data.status === 'To Bill';
    }
}
