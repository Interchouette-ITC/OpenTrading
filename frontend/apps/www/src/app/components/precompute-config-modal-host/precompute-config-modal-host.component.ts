// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { PrecomputeConfigModalComponent } from '../precompute-config-modal/precompute-config-modal.component';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import { PrecomputeConfigService } from '../../core/shell/precompute-config.service';
import { PrecomputeConfigModalService } from '../../core/shell/precompute-config-modal.service';
import type { PrecomputeConfig } from '../../core/types/precompute-config.types';

/** Precompute config modal driven by PrecomputeConfigModalService. */
@Component({
  selector: 'app-precompute-config-modal-host',
  standalone: true,
  imports: [PrecomputeConfigModalComponent],
  template: `
    <app-precompute-config-modal
      [isOpen]="modal.isOpen()"
      [currentTimeframe]="chartInterval.interval()"
      [config]="precomputeConfig()"
      (closed)="modal.close()"
      (configChange)="onConfigChange($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrecomputeConfigModalHostComponent {
  protected readonly modal = inject(PrecomputeConfigModalService);
  protected readonly chartInterval = inject(ChartIntervalService);
  private readonly precomputeConfigService = inject(PrecomputeConfigService);

  protected readonly precomputeConfig = computed(() =>
    this.precomputeConfigService.getConfig(this.chartInterval.interval()),
  );

  protected onConfigChange(config: PrecomputeConfig): void {
    this.precomputeConfigService.setConfig(
      this.chartInterval.interval(),
      config,
    );
  }
}
