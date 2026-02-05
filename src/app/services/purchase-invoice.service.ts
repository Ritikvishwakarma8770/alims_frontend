import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class PurchaseInvoiceService {

    private baseUrl = environment.apiUrl;

    constructor(private http: HttpClient) { }

    /**
     * Fetch Purchase Invoices from ERPNext
     */
    getPurchaseInvoices(
        filters?: any,
        limitStart: number = 0,
        limitPageLength: number = 20,
        orderBy: string = 'creation desc'
    ): Observable<any> {
        const fields = JSON.stringify([
            "name",
            "supplier",
            "posting_date",
            "due_date",
            "grand_total",
            "outstanding_amount",
            "status",
            "company"
        ]);

        let url = `${this.baseUrl}/api/resource/Purchase Invoice?fields=${fields}&limit_start=${limitStart}&limit_page_length=${limitPageLength}&order_by=${encodeURIComponent(orderBy)}`;

        if (filters) {
            url += `&filters=${JSON.stringify(filters)}`;
        }

        return this.http.get(url, { withCredentials: true });
    }

    /**
     * Get total count of Purchase Invoices
     */
    getPurchaseInvoiceCount(filters?: any): Observable<any> {
        return this.http.post(
            `${this.baseUrl}/api/method/frappe.client.get_count`,
            {
                doctype: 'Purchase Invoice',
                filters: filters || {}
            },
            { withCredentials: true }
        );
    }

    /**
     * Get single Purchase Invoice details
     */
    getPurchaseInvoiceById(id: string): Observable<any> {
        return this.http.get(
            `${this.baseUrl}/api/resource/Purchase Invoice/${id}`,
            { withCredentials: true }
        );
    }

    /**
     * Create Payment Entry from Purchase Invoice
     * Using custom API: base_url/api/method/mahakaal.api.payment_entry.create_and_submit_payment_entry
     */
    createPaymentEntry(purchaseInvoiceId: string): Observable<any> {
        return this.http.post(
            `${this.baseUrl}/api/method/mahakaal.api.payment_entry.create_and_submit_payment_entry`,
            {
                purchase_invoice: purchaseInvoiceId
            },
            { withCredentials: true }
        );
    }

    /**
     * Get dashboard statistics
     */
    getDashboardStats(): Observable<any> {
        return new Observable(observer => {
            import('rxjs').then(({ forkJoin }) => {
                forkJoin({
                    total: this.getPurchaseInvoiceCount(),
                    unpaid: this.getPurchaseInvoiceCount({ status: ['in', ['Unpaid', 'Overdue']] }),
                    paid: this.getPurchaseInvoiceCount({ status: 'Paid' }),
                    overdue: this.getPurchaseInvoiceCount({ status: 'Overdue' })
                }).subscribe({
                    next: (results) => {
                        observer.next(results);
                        observer.complete();
                    },
                    error: (err) => observer.error(err)
                });
            });
        });
    }

    /**
     * Get data for monthly trend (last 12 months)
     */
    getMonthlyTrendData(): Observable<any> {
        const fields = JSON.stringify(["name", "posting_date"]);
        return this.http.get(
            `${this.baseUrl}/api/resource/Purchase Invoice?fields=${fields}&limit_page_length=1000&order_by=posting_date desc`,
            { withCredentials: true }
        );
    }
}
