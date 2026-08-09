// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  AppMenuActionsService,
  type AppMenuActionId,
} from '../../core/shell/app-menu-actions.service';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { LegalAcceptanceService } from '../../core/shell/legal-acceptance.service';
import { formatMenuShortcut } from '../../core/shell/menu-shortcut.util';
import { AssetIconComponent } from '../asset-icon/asset-icon.component';
import { symbolToBase } from '../../core/market/asset-name.util';
import { SupportLinksService } from '../../core/shell/support-links.service';

interface TopbarMenuItem {
  action: AppMenuActionId;
  label: string;
  shortcut?: string;
  mainOnly?: boolean;
}

interface TopbarMenuGroup {
  items: TopbarMenuItem[];
}

const WORKSPACE_MENU_GROUP: TopbarMenuGroup = {
  items: [
    {
      action: 'openAiChat',
      label: 'Open AI Chat',
      shortcut: formatMenuShortcut('CmdOrCtrl+Shift+A'),
      mainOnly: true,
    },
    {
      action: 'addSection',
      label: 'Add Section',
      shortcut: formatMenuShortcut('CmdOrCtrl+Shift+N'),
      mainOnly: true,
    },
    {
      action: 'addSymbol',
      label: 'Add Symbol',
      shortcut: formatMenuShortcut('CmdOrCtrl+Shift+W'),
      mainOnly: true,
    },
    {
      action: 'screenshot',
      label: 'Screenshots',
      shortcut: formatMenuShortcut('CmdOrCtrl+Shift+P'),
    },
  ],
};

const DISPLAY_MENU_GROUP: TopbarMenuGroup = {
  items: [
    {
      action: 'alertSounds',
      label: 'Alert sounds',
    },
    {
      action: 'appSettings',
      label: 'Settings',
    },
  ],
};

const AI_MENU_GROUP: TopbarMenuGroup = {
  items: [
    {
      action: 'llmSettings',
      label: 'LLM Settings',
      shortcut: formatMenuShortcut('CmdOrCtrl+Shift+L'),
    },
    {
      action: 'precomputeConfig',
      label: 'Configure Precomputed Data',
      shortcut: formatMenuShortcut('CmdOrCtrl+Shift+D'),
    },
  ],
};

const HELP_MENU_GROUP: TopbarMenuGroup = {
  items: [
    {
      action: 'legal',
      label: 'Risk disclaimer and privacy',
    },
    {
      action: 'feedback',
      label: 'Send feedback',
    },
    {
      action: 'supportDevelopment',
      label: 'Support development',
    },
    {
      action: 'about',
      label: 'About OpenTrading',
    },
  ],
};

/** Shared top bar brand: OpenTrading logo, current symbol, exchange. Optional interval label (e.g. in popup). */
@Component({
  selector: 'app-topbar-brand',
  standalone: true,
  imports: [AssetIconComponent],
  templateUrl: './topbar-brand.component.html',
  styleUrl: './topbar-brand.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopbarBrandComponent {
  readonly chartSelection = inject(ChartSelectionService);
  private readonly legal = inject(LegalAcceptanceService);
  private readonly appMenuActions = inject(AppMenuActionsService);
  private readonly supportLinks = inject(SupportLinksService);
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  /** When set, shown after exchange (e.g. "1h", "D"). */
  readonly intervalLabel = input<string | null | undefined>(null);
  protected readonly menuOpen = signal(false);
  private readonly supportMenuVisible = signal(false);

  /** Constructs the instance. */
  constructor() {
    void this.supportLinks.ensureLoaded().then((config) => {
      this.supportMenuVisible.set(this.supportLinks.isMenuVisible(config));
    });
  }

  protected readonly pairBaseSymbol = computed(() => {
    const symbol = this.chartSelection.selection()?.symbol;
    return symbol ? symbolToBase(symbol) : '';
  });

  protected readonly showMenu = computed(() => true);
  protected readonly isMainWindow = computed(() =>
    this.appMenuActions.isMainWindowContext(),
  );
  protected readonly workspaceMenuGroup = WORKSPACE_MENU_GROUP;
  protected readonly displayMenuGroup = DISPLAY_MENU_GROUP;
  protected readonly aiMenuGroup = AI_MENU_GROUP;
  protected readonly helpMenuGroup = computed(() => {
    if (!this.supportMenuVisible()) {
      return {
        items: HELP_MENU_GROUP.items.filter(
          (item) => item.action !== 'supportDevelopment',
        ),
      };
    }
    return HELP_MENU_GROUP;
  });

  protected onLogoClick(): void {
    if (!this.showMenu()) {
      return;
    }
    this.menuOpen.update((v) => !v);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.menuOpen()) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Node)) {
      return;
    }
    if (!this.hostRef.nativeElement.contains(target)) {
      this.menuOpen.set(false);
    }
  }

  protected isItemDisabled(item: TopbarMenuItem): boolean {
    return item.mainOnly === true && !this.isMainWindow();
  }

  protected onMenuItemClick(item: TopbarMenuItem): void {
    if (this.isItemDisabled(item)) {
      return;
    }
    this.appMenuActions.dispatch(item.action);
    this.menuOpen.set(false);
  }
}
