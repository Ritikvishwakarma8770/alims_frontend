import { CommonModule } from '@angular/common';
import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { PaymentEntryService } from '../../services/payment-entry.service';
import { NgApexchartsModule } from 'ng-apexcharts';
import {
    ApexAxisChartSeries,
    ApexChart,
    ApexXAxis,
    ApexTitleSubtitle,
    ApexStroke,
    ApexTooltip,
    ApexDataLabels,
    ApexPlotOptions,
    ApexYAxis,
    ApexLegend,
    ApexGrid
} from 'ng-apexcharts';

interface PaymentEntry {
    name: string;
    posting_date: string;
    party_name: string;
    payment_type: string;
    status: string;
    paid_amount: number;
}

export type ChartOptions = {
    series: ApexAxisChartSeries | number[];
    chart: ApexChart;
    xaxis: ApexXAxis;
    title: ApexTitleSubtitle;
    stroke: ApexStroke;
    tooltip: ApexTooltip;
    dataLabels: ApexDataLabels;
    plotOptions: ApexPlotOptions;
    yaxis: ApexYAxis;
    legend: ApexLegend;
    grid: ApexGrid;
    labels: string[];
    colors: string[];
};

@Component({
    selector: 'app-payment-entry',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterModule, HttpClientModule, NgApexchartsModule],
    templateUrl: './payment-entry.html',
    styleUrl: './payment-entry.scss'
})
export class PaymentEntryComponent implements OnInit {

    // Dashboard Stats
    stats = signal({ total: 0 });
    isChartLoaded = signal(false);

    // Chart Options
    chartOptions: Partial<ChartOptions> | any;

    // Signals for Pagination & Sorting
    pageSize = signal(10);
    currentPage = signal(1);
    sortColumn = signal<keyof PaymentEntry | ''>('');
    sortDirection = signal<'asc' | 'desc'>('desc');

    private paymentEntryService = inject(PaymentEntryService);

    // Queries
    countQuery = injectQuery(() => ({
        queryKey: ['payment-entries-count'],
        queryFn: async () => {
            return lastValueFrom(this.paymentEntryService.getPaymentEntryCount());
        },
    }));

    dataQuery = injectQuery(() => ({
        queryKey: ['payment-entries', this.currentPage(), this.pageSize(), this.sortColumn(), this.sortDirection()],
        queryFn: async () => {
            let orderBy = 'creation desc';
            if (this.sortColumn()) {
                orderBy = `${this.sortColumn()} ${this.sortDirection()}`;
            }
            return lastValueFrom(
                this.paymentEntryService.getPaymentEntries(
                    undefined,
                    (this.currentPage() - 1) * this.pageSize(),
                    this.pageSize(),
                    orderBy
                )
            );
        },
        placeholderData: keepPreviousData
    }));

    // Derived State
    totalRecords = computed(() => this.countQuery.data()?.message || 0);
    entries = computed(() => this.dataQuery.data()?.data || []);
    loading = computed(() => this.dataQuery.isPending());
    error = computed(() => this.dataQuery.error());

    constructor() {
        this.initCharts();
    }

    ngOnInit(): void {
        this.loadDashboardStats();
        this.loadTrendData();
    }

    loadDashboardStats() {
        this.paymentEntryService.getDashboardStats().subscribe({
            next: (data: any) => {
                this.stats.set({
                    total: data.total?.message || 0
                });
            },
            error: (err) => console.error('Failed to load stats', err)
        });
    }

    loadTrendData() {
        this.paymentEntryService.getMonthlyTrendData().subscribe({
            next: (res: any) => {
                const data = res.data || [];

                // Process last 12 months
                const months = [];
                const counts = [];
                const today = new Date();

                for (let i = 11; i >= 0; i--) {
                    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
                    const monthKey = d.toLocaleString('default', { month: 'short', year: 'numeric' });
                    months.push(monthKey);

                    const count = data.filter((item: any) => {
                        if (!item.posting_date) return false;
                        const itemDate = new Date(item.posting_date);
                        return itemDate.getMonth() === d.getMonth() && itemDate.getFullYear() === d.getFullYear();
                    }).length;

                    counts.push(count);
                }

                this.chartOptions = {
                    ...this.chartOptions,
                    series: [{
                        name: "Payment Entries",
                        data: counts
                    }],
                    xaxis: {
                        categories: months
                    }
                };
                this.isChartLoaded.set(true);
            },
            error: (err) => console.error('Failed to load trend data', err)
        });
    }

    initCharts() {
        this.chartOptions = {
            series: [{
                name: "Payment Entries",
                data: []
            }],
            chart: {
                height: 250,
                type: "line",
                toolbar: { show: false }
            },
            dataLabels: { enabled: false },
            stroke: { curve: 'smooth' },
            xaxis: { categories: [] },
            grid: {
                row: {
                    colors: ["#f3f3f3", "transparent"],
                    opacity: 0.5
                }
            }
        };
    }



    get totalPages(): number {
        return Math.ceil(this.totalRecords() / this.pageSize());
    }

    /**
     * Change sorting column and direction
     */
    changeSort(column: keyof PaymentEntry): void {
        if (this.sortColumn() === column) {
            this.sortDirection.update(d => d === 'asc' ? 'desc' : 'asc');
        } else {
            this.sortColumn.set(column);
            this.sortDirection.set('asc');
        }
        // Reset to first page
        this.currentPage.set(1);
    }

    /**
     * Change current page
     */
    changePage(page: number): void {
        if (page < 1 || page > this.totalPages) {
            return;
        }

        this.currentPage.set(page);
    }

    /**
     * Handle page size change
     */
    onPageSizeChange(): void {
        this.currentPage.set(1);
    }

    refreshList() {
        this.currentPage.set(1);
        this.dataQuery.refetch();
        this.countQuery.refetch();
    }
}
