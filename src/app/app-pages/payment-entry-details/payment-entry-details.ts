import { CommonModule } from '@angular/common';
import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { PaymentEntryService } from '../../services/payment-entry.service';

@Component({
    selector: 'app-payment-entry-details',
    standalone: true,
    imports: [CommonModule, RouterModule, HttpClientModule],
    templateUrl: './payment-entry-details.html',
    styleUrl: './payment-entry-details.scss'
})
export class PaymentEntryDetailsComponent implements OnInit {

    private route = inject(ActivatedRoute);
    private router = inject(Router);
    private paymentEntryService = inject(PaymentEntryService);

    entryId = signal<string>('');

    // Query to fetch details
    detailsQuery = injectQuery(() => ({
        queryKey: ['payment-entry', this.entryId()],
        queryFn: async () => {
            if (!this.entryId()) return null;
            return lastValueFrom(this.paymentEntryService.getPaymentEntryById(this.entryId()));
        },
        enabled: !!this.entryId()
    }));

    entryData = computed(() => this.detailsQuery.data()?.data || null);
    loading = computed(() => this.detailsQuery.isPending());
    error = computed(() => this.detailsQuery.error());

    constructor() {
        this.route.paramMap.subscribe(params => {
            const id = params.get('id');
            if (id) {
                this.entryId.set(id);
            }
        });
    }

    ngOnInit(): void {
    }
}
