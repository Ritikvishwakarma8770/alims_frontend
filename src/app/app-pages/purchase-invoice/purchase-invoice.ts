import { CommonModule } from '@angular/common';
import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { PurchaseInvoiceService } from '../../services/purchase-invoice.service';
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

interface PurchaseInvoice {
    name: string;
    supplier: string;
    posting_date: string;
    due_date: string;
    grand_total: number;
    outstanding_amount: number;
    status: string;
    company: string;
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
    selector: 'app-purchase-invoice',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterModule, HttpClientModule, NgApexchartsModule],
    templateUrl: './purchase-invoice.html',
    styleUrl: './purchase-invoice.scss'
})
export class PurchaseInvoiceComponent implements OnInit {

    // Dashboard Stats
    stats = signal({ total: 0, unpaid: 0, paid: 0, overdue: 0 });
    isStatusChartLoaded = signal(false);
    isTrendChartLoaded = signal(false);

    // Chart Options
    trendChartOptions: Partial<ChartOptions> | any;
    statusChartOptions: Partial<ChartOptions> | any;

    // Signals for Pagination & Sorting
    pageSize = signal(10);
    currentPage = signal(1);
    sortColumn = signal<keyof PurchaseInvoice | ''>('');
    sortDirection = signal<'asc' | 'desc'>('desc');

    private purchaseInvoiceService = inject(PurchaseInvoiceService);

    // Queries
    countQuery = injectQuery(() => ({
        queryKey: ['purchase-invoices-count'],
        queryFn: async () => {
            return lastValueFrom(this.purchaseInvoiceService.getPurchaseInvoiceCount());
        },
    }));

    dataQuery = injectQuery(() => ({
        queryKey: ['purchase-invoices', this.currentPage(), this.pageSize(), this.sortColumn(), this.sortDirection()],
        queryFn: async () => {
            let orderBy = 'creation desc';
            if (this.sortColumn()) {
                orderBy = `${this.sortColumn()} ${this.sortDirection()}`;
            }
            return lastValueFrom(
                this.purchaseInvoiceService.getPurchaseInvoices(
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
    invoices = computed(() => this.dataQuery.data()?.data || []);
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
        this.purchaseInvoiceService.getDashboardStats().subscribe({
            next: (data: any) => {
                const s = {
                    total: data.total?.message || 0,
                    unpaid: data.unpaid?.message || 0,
                    paid: data.paid?.message || 0,
                    overdue: data.overdue?.message || 0
                };
                this.stats.set(s);

                // Update Status Chart
                this.statusChartOptions = {
                    ...this.statusChartOptions,
                    series: [s.unpaid, s.paid, s.overdue],
                };
                this.isStatusChartLoaded.set(true);
            },
            error: (err) => console.error('Failed to load stats', err)
        });
    }

    loadTrendData() {
        this.purchaseInvoiceService.getMonthlyTrendData().subscribe({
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

                this.trendChartOptions = {
                    ...this.trendChartOptions,
                    series: [{
                        name: "Purchase Invoices",
                        data: counts
                    }],
                    xaxis: {
                        categories: months
                    }
                };
                this.isTrendChartLoaded.set(true);
            },
            error: (err) => console.error('Failed to load trend data', err)
        });
    }

    initCharts() {
        // Trend Chart
        this.trendChartOptions = {
            series: [{
                name: "Purchase Invoices",
                data: []
            }],
            chart: {
                height: 250,
                type: "bar",
                toolbar: { show: false }
            },
            dataLabels: { enabled: false },
            plotOptions: {
                bar: {
                    borderRadius: 4,
                    columnWidth: '45%',
                }
            },
            stroke: { show: true, width: 2, colors: ['transparent'] },
            xaxis: { categories: [] },
            fill: { opacity: 1 },
            tooltip: {
                y: {
                    formatter: function (val: any) {
                        return val;
                    }
                }
            }
        };

        // Status Chart
        this.statusChartOptions = {
            series: [0, 0, 0],
            chart: {
                type: "donut",
                height: 250
            },
            labels: ["Unpaid", "Paid", "Overdue"],
            colors: ["#ffc107", "#28a745", "#dc3545"],
            legend: {
                position: 'bottom'
            },
            dataLabels: {
                enabled: true
            },
            responsive: [{
                breakpoint: 480,
                options: {
                    chart: {
                        width: 200
                    },
                    legend: {
                        position: 'bottom'
                    }
                }
            }]
        };
    }

    get totalPages(): number {
        return Math.ceil(this.totalRecords() / this.pageSize());
    }

    /**
     * Change sorting column and direction
     */
    changeSort(column: keyof PurchaseInvoice): void {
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
