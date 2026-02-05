import { CommonModule } from '@angular/common';
import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { injectQuery, keepPreviousData } from '@tanstack/angular-query-experimental';
import { lastValueFrom } from 'rxjs';
import { PurchaseReceiptService } from '../../services/purchase-receipt.service';
import { NgApexchartsModule } from 'ng-apexcharts';
import {
    ApexAxisChartSeries,
    ApexChart,
    ApexXAxis,
    ApexTitleSubtitle,
    ApexStroke,
    ApexTooltip,
    ApexDataLabels
} from 'ng-apexcharts';

interface PurchaseReceipt {
    name: string;
    supplier: string;
    posting_date: string;
    grand_total: number;
    status: string;
    company: string;
}

export type ChartOptions = {
    series: ApexAxisChartSeries;
    chart: ApexChart;
    xaxis: ApexXAxis;
    title: ApexTitleSubtitle;
    stroke: ApexStroke;
    tooltip: ApexTooltip;
    dataLabels: ApexDataLabels;
};

@Component({
    selector: 'app-purchase-receipt',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterModule, HttpClientModule, NgApexchartsModule],
    templateUrl: './purchase-receipt.html',
    styleUrl: './purchase-receipt.scss'
})
export class PurchaseReceiptComponent implements OnInit {

    // Dashboard Stats
    stats = signal({ total: 0, toBill: 0, completed: 0 });
    isChartLoaded = signal(false);

    // Chart Options
    chartOptions: Partial<ChartOptions> | any;

    // Signals for Pagination & Sorting
    pageSize = signal(10);
    currentPage = signal(1);
    sortColumn = signal<keyof PurchaseReceipt | ''>('');
    sortDirection = signal<'asc' | 'desc'>('desc');

    private purchaseReceiptService = inject(PurchaseReceiptService);

    // Queries
    countQuery = injectQuery(() => ({
        queryKey: ['purchase-receipts-count'],
        queryFn: async () => {
            return lastValueFrom(this.purchaseReceiptService.getPurchaseReceiptCount());
        },
    }));

    dataQuery = injectQuery(() => ({
        queryKey: ['purchase-receipts', this.currentPage(), this.pageSize(), this.sortColumn(), this.sortDirection()],
        queryFn: async () => {
            let orderBy = 'creation desc';
            if (this.sortColumn()) {
                orderBy = `${this.sortColumn()} ${this.sortDirection()}`;
            }
            return lastValueFrom(
                this.purchaseReceiptService.getPurchaseReceipts(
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
    receipts = computed(() => this.dataQuery.data()?.data || []);
    loading = computed(() => this.dataQuery.isPending());
    error = computed(() => this.dataQuery.error());

    constructor() {
        this.initChart();
    }

    ngOnInit(): void {
        this.loadDashboardStats();
        this.loadTrendData();
    }

    loadDashboardStats() {
        this.purchaseReceiptService.getDashboardStats().subscribe({
            next: (data: any) => {
                this.stats.set({
                    total: data.total?.message || 0,
                    toBill: data.toBill?.message || 0,
                    completed: data.completed?.message || 0
                });
            },
            error: (err) => console.error('Failed to load stats', err)
        });
    }

    loadTrendData() {
        this.purchaseReceiptService.getMonthlyTrendData().subscribe({
            next: (res: any) => {
                const data = res.data || [];
                const monthlyCounts: { [key: string]: number } = {};

                // Process last 12 months
                const months = [];
                const counts = [];
                const today = new Date();

                for (let i = 11; i >= 0; i--) {
                    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
                    const monthKey = d.toLocaleString('default', { month: 'short', year: 'numeric' }); // e.g., "Jan 2025"
                    months.push(monthKey);

                    // Filter data for this month
                    // Format of posting_date in ERPNext is usually YYYY-MM-DD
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
                        name: "Purchase Receipts",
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

    initChart() {
        this.chartOptions = {
            series: [{
                name: "Purchase Receipts",
                data: []
            }],
            chart: {
                height: 250,
                type: "line",
                zoom: {
                    enabled: false
                },
                toolbar: {
                    show: false
                }
            },
            dataLabels: {
                enabled: false
            },
            stroke: {
                curve: "smooth"
            },
            title: {
                align: "left"
            },
            grid: {
                row: {
                    colors: ["#f3f3f3", "transparent"],
                    opacity: 0.5
                }
            },
            xaxis: {
                categories: []
            }
        };
    }

    get totalPages(): number {
        return Math.ceil(this.totalRecords() / this.pageSize());
    }

    /**
     * Change sorting column and direction
     */
    changeSort(column: keyof PurchaseReceipt): void {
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
