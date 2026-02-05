import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class PaymentEntryService {

    private baseUrl = environment.apiUrl;

    constructor(private http: HttpClient) { }

    /**
     * Fetch Payment Entries from ERPNext
     */
    getPaymentEntries(
        filters?: any,
        limitStart: number = 0,
        limitPageLength: number = 20,
        orderBy: string = 'creation desc'
    ): Observable<any> {
        const fields = JSON.stringify([
            "name",
            "posting_date",
            "party_name",
            "payment_type",
            "status",
            "paid_amount",
            "docstatus"
        ]);

        let url = `${this.baseUrl}/api/resource/Payment Entry?fields=${fields}&limit_start=${limitStart}&limit_page_length=${limitPageLength}&order_by=${encodeURIComponent(orderBy)}`;

        if (filters) {
            url += `&filters=${JSON.stringify(filters)}`;
        }

        return this.http.get(url, { withCredentials: true });
    }

    /**
     * Get total count of Payment Entries
     */
    getPaymentEntryCount(filters?: any): Observable<any> {
        return this.http.post(
            `${this.baseUrl}/api/method/frappe.client.get_count`,
            {
                doctype: 'Payment Entry',
                filters: filters || {}
            },
            { withCredentials: true }
        );
    }

    /**
     * Get single Payment Entry details
     */
    getPaymentEntryById(id: string): Observable<any> {
        return this.http.get(
            `${this.baseUrl}/api/resource/Payment Entry/${id}`,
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
                    total: this.getPaymentEntryCount()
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
     * Get data for monthly trend
     */
    getMonthlyTrendData(): Observable<any> {
        const fields = JSON.stringify(["name", "posting_date"]);
        return this.http.get(
            `${this.baseUrl}/api/resource/Payment Entry?fields=${fields}&limit_page_length=1000&order_by=posting_date desc`,
            { withCredentials: true }
        );
    }
}
