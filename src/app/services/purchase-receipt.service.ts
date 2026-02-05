import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class PurchaseReceiptService {

    private baseUrl = environment.apiUrl;

    constructor(private http: HttpClient) { }

    /**
     * Fetch Purchase Receipts from ERPNext
     */
    getPurchaseReceipts(
        filters?: any,
        limitStart: number = 0,
        limitPageLength: number = 20,
        orderBy: string = 'creation desc'
    ): Observable<any> {
        const fields = JSON.stringify([
            "name",
            "supplier",
            "posting_date",
            "grand_total",
            "status",
            "company",
            "docstatus" // To check if it's submitted/cancelled
        ]);

        let url = `${this.baseUrl}/api/resource/Purchase Receipt?fields=${fields}&limit_start=${limitStart}&limit_page_length=${limitPageLength}&order_by=${encodeURIComponent(orderBy)}`;

        if (filters) {
            url += `&filters=${JSON.stringify(filters)}`;
        }

        return this.http.get(url, { withCredentials: true });
    }

    /**
     * Get total count of Purchase Receipts
     */
    getPurchaseReceiptCount(filters?: any): Observable<any> {
        return this.http.post(
            `${this.baseUrl}/api/method/frappe.client.get_count`,
            {
                doctype: 'Purchase Receipt',
                filters: filters || {}
            },
            { withCredentials: true }
        );
    }

    /**
     * Get single Purchase Receipt details
     */
    getPurchaseReceiptById(id: string): Observable<any> {
        return this.http.get(
            `${this.baseUrl}/api/resource/Purchase Receipt/${id}`,
            { withCredentials: true }
        );
    }

    /**
     * Create Purchase Invoice from Purchase Receipt
     * Using custom API: base_url/api/method/mahakaal.api.purchase_receipt.create_and_submit_pi_from_pr
     */
    createPurchaseInvoice(purchaseReceiptId: string): Observable<any> {
        return this.http.post(
            `${this.baseUrl}/api/method/mahakaal.api.purchase_receipt.create_and_submit_pi_from_pr`,
            {
                purchase_receipt: purchaseReceiptId
            },
            { withCredentials: true }
        );
    }
    /**
     * Get dashboard statistics
     */
    getDashboardStats(): Observable<any> {
        // We need counts for: Total, To Bill, Completed
        // Frappe doesn't support multiple counts in one call easily without custom API.
        // We will make 3 parallel calls in the component or use a forkJoin here if preferred, 
        // but for service cleanlyness, we'll expose individual count methods or a consolidated one that returns forkJoin.
        // Let's expose a consolidated one using forkJoin would require importing it. 
        // Simpler for now: let component handle parallelism or provide simple methods.
        // Actually, let's provide a combined observable for ease of use.
        return new Observable(observer => {
            import('rxjs').then(({ forkJoin }) => {
                forkJoin({
                    total: this.getPurchaseReceiptCount(),
                    toBill: this.getPurchaseReceiptCount({ status: 'To Bill' }),
                    completed: this.getPurchaseReceiptCount({ status: 'Completed' })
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
     * Fetches minimal data to aggregate on client side
     */
    getMonthlyTrendData(): Observable<any> {
        const fields = JSON.stringify(["name", "posting_date"]);
        // Fetch last 12 months data approx (limit 1000 should be enough for trend)
        return this.http.get(
            `${this.baseUrl}/api/resource/Purchase Receipt?fields=${fields}&limit_page_length=1000&order_by=posting_date desc`,
            { withCredentials: true }
        );
    }
}
