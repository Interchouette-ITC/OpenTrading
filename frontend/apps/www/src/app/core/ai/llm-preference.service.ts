// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal, computed } from '@angular/core';
import { LocalStorageService } from '../shell/local-storage.service';
import {
  formatLlmProviderLabel,
  isLlmProviderId,
  LLM_PROVIDER_GROUPS,
  LLM_PROVIDER_IDS,
  type LlmProviderId,
} from '../constants/llm-providers.constants';
import { FIRST_LOAD_LLM_PROVIDER } from '../constants/first-load.defaults';
import { LLM_ROLE_PREFS_STORAGE_KEY } from '../constants/storage-keys';

export type LlmRole = 'finance' | 'chat' | 'vision';

export const LLM_ROLES: readonly LlmRole[] = ['finance', 'chat', 'vision'];

interface RolePrefs {
  provider: LlmProviderId;
  modelsByProvider: Partial<Record<LlmProviderId, string | null>>;
}

interface RolePrefsStore {
  finance: RolePrefs;
  chat: RolePrefs;
  vision: RolePrefs;
}

function emptyRolePrefs(
  provider: LlmProviderId = FIRST_LOAD_LLM_PROVIDER,
): RolePrefs {
  return { provider, modelsByProvider: {} };
}

function parseProvider(value: unknown): LlmProviderId {
  if (typeof value !== 'string') return FIRST_LOAD_LLM_PROVIDER;
  const lower = value.toLowerCase();
  if (isLlmProviderId(lower)) return lower;
  return FIRST_LOAD_LLM_PROVIDER;
}

function parseModelValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * Persists per-role LLM provider and model selections for chat requests.
 */
@Injectable({
  providedIn: 'root',
})
export class LlmPreferenceService {
  private readonly storage = inject(LocalStorageService);

  private readonly roleStore = this.buildInitialRoleStore();

  private readonly financeProviderSignal = signal<LlmProviderId>(
    this.roleStore.finance.provider,
  );
  private readonly chatProviderSignal = signal<LlmProviderId>(
    this.roleStore.chat.provider,
  );
  private readonly visionProviderSignal = signal<LlmProviderId>(
    this.roleStore.vision.provider,
  );
  private readonly financeModelSignal = signal<string | null>(
    this.modelForRole('finance'),
  );
  private readonly chatModelSignal = signal<string | null>(
    this.modelForRole('chat'),
  );
  private readonly visionModelSignal = signal<string | null>(
    this.modelForRole('vision'),
  );

  readonly financeProvider = this.financeProviderSignal.asReadonly();
  readonly chatProvider = this.chatProviderSignal.asReadonly();
  readonly visionProvider = this.visionProviderSignal.asReadonly();
  readonly financeModel = this.financeModelSignal.asReadonly();
  readonly chatModel = this.chatModelSignal.asReadonly();
  readonly visionModel = this.visionModelSignal.asReadonly();

  readonly provider = this.chatProviderSignal.asReadonly();
  readonly model = this.chatModelSignal.asReadonly();

  readonly providerGroups = LLM_PROVIDER_GROUPS;

  readonly effectiveFinanceModel = computed(
    () => this.financeModelSignal() ?? '',
  );
  readonly effectiveChatModel = computed(() => this.chatModelSignal() ?? '');
  readonly effectiveVisionModel = computed(
    () => this.visionModelSignal() ?? '',
  );

  readonly effectiveModel = this.effectiveChatModel;

  /** Returns the persisted provider id for the role. */
  getRoleProvider(role: LlmRole): LlmProviderId {
    return this.providerSignalForRole(role)();
  }

  /** Sets the provider for the role and persists the current model under the old provider. */
  setRoleProvider(role: LlmRole, provider: LlmProviderId): void {
    const currentProvider = this.getRoleProvider(role);
    if (currentProvider === provider) {
      return;
    }
    this.persistRoleModel(role, currentProvider, this.getRoleModel(role));
    const rolePrefs = this.getRolePrefs(role);
    rolePrefs.provider = provider;
    this.roleStore[role] = rolePrefs;
    this.persistRoleStore();
    this.providerSignalForRole(role).set(provider);
    this.setRoleModelSignal(role, this.getModelForRoleProvider(role, provider));
  }

  /** Returns the persisted model id for the role, or null. */
  getRoleModel(role: LlmRole): string | null {
    return this.modelSignalForRole(role)();
  }

  /** Sets and persists the model id for the role under its current provider. */
  setRoleModel(role: LlmRole, model: string | null): void {
    this.modelSignalForRole(role).set(model);
    this.persistRoleModel(role, this.getRoleProvider(role), model);
  }

  /** Returns the stored model id for the role and provider, or null. */
  getModelForRoleProvider(
    role: LlmRole,
    provider: LlmProviderId,
  ): string | null {
    return this.getRolePrefs(role).modelsByProvider[provider] ?? null;
  }

  /** Returns the chat-role provider id. */
  getProvider(): LlmProviderId {
    return this.getRoleProvider('chat');
  }

  /** Sets the chat-role provider id. */
  setProvider(provider: LlmProviderId): void {
    this.setRoleProvider('chat', provider);
  }

  /** Returns the chat-role model id, or null. */
  getModel(): string | null {
    return this.getRoleModel('chat');
  }

  /** Sets the chat-role model id. */
  setModel(model: string | null): void {
    this.setRoleModel('chat', model);
  }

  /** Returns the finance-role model id, or null. */
  getFinanceModel(): string | null {
    return this.getRoleModel('finance');
  }

  /** Sets the finance-role model id. */
  setFinanceModel(model: string | null): void {
    this.setRoleModel('finance', model);
  }

  /** Returns the vision-role model id, or null. */
  getVisionModel(): string | null {
    return this.getRoleModel('vision');
  }

  /** Sets the vision-role model id. */
  setVisionModel(model: string | null): void {
    this.setRoleModel('vision', model);
  }

  /** Returns effective provider and model ids for all roles used in chat requests. */
  getRequestPreference(): {
    chatProvider: LlmProviderId;
    financeProvider: LlmProviderId;
    visionProvider: LlmProviderId;
    model: string;
    financeModel: string;
    visionModel: string;
  } {
    return {
      chatProvider: this.getRoleProvider('chat'),
      financeProvider: this.getRoleProvider('finance'),
      visionProvider: this.getRoleProvider('vision'),
      model: this.effectiveChatModel(),
      financeModel: this.effectiveFinanceModel(),
      visionModel: this.effectiveVisionModel(),
    };
  }

  /** Type guard for valid LLM provider id strings. */
  isProviderId(value: string): value is LlmProviderId {
    return isLlmProviderId(value);
  }

  /** Computed provider option list with active flag for the given role. */
  providerOptionsForRole(role: LlmRole) {
    return computed(() =>
      LLM_PROVIDER_IDS.map((id) => ({
        id,
        label: formatLlmProviderLabel(id),
        active: this.getRoleProvider(role) === id,
      })),
    );
  }

  private buildInitialRoleStore(): RolePrefsStore {
    return (
      this.loadRolePrefsStore() ?? {
        finance: emptyRolePrefs(),
        chat: emptyRolePrefs(),
        vision: emptyRolePrefs(),
      }
    );
  }

  private loadRolePrefsStore(): RolePrefsStore | null {
    const raw = this.storage.get<unknown>(LLM_ROLE_PREFS_STORAGE_KEY, null);
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return null;
    }
    const store = raw as Partial<Record<LlmRole, Partial<RolePrefs>>>;
    const result: RolePrefsStore = {
      finance: emptyRolePrefs(),
      chat: emptyRolePrefs(),
      vision: emptyRolePrefs(),
    };
    for (const role of LLM_ROLES) {
      const entry = store[role];
      if (entry === undefined || typeof entry !== 'object' || entry === null) {
        continue;
      }
      const provider = parseProvider(entry.provider);
      const modelsByProvider: Partial<Record<LlmProviderId, string | null>> =
        {};
      const rawModels = entry.modelsByProvider;
      if (
        typeof rawModels === 'object' &&
        rawModels !== null &&
        !Array.isArray(rawModels)
      ) {
        for (const [key, value] of Object.entries(rawModels)) {
          if (!isLlmProviderId(key)) continue;
          modelsByProvider[key] = parseModelValue(value);
        }
      }
      result[role] = { provider, modelsByProvider };
    }
    return result;
  }

  private getRolePrefs(role: LlmRole): RolePrefs {
    return {
      provider: this.roleStore[role].provider,
      modelsByProvider: { ...this.roleStore[role].modelsByProvider },
    };
  }

  private persistRoleStore(): void {
    this.storage.set(LLM_ROLE_PREFS_STORAGE_KEY, this.roleStore);
  }

  private persistRoleModel(
    role: LlmRole,
    provider: LlmProviderId,
    model: string | null,
  ): void {
    const rolePrefs = this.getRolePrefs(role);
    if (model === null) {
      delete rolePrefs.modelsByProvider[provider];
    } else {
      rolePrefs.modelsByProvider[provider] = model;
    }
    this.roleStore[role] = rolePrefs;
    this.persistRoleStore();
  }

  private modelForRole(role: LlmRole): string | null {
    const rolePrefs = this.roleStore[role];
    return rolePrefs.modelsByProvider[rolePrefs.provider] ?? null;
  }

  private providerSignalForRole(role: LlmRole) {
    switch (role) {
      case 'finance':
        return this.financeProviderSignal;
      case 'chat':
        return this.chatProviderSignal;
      case 'vision':
        return this.visionProviderSignal;
    }
  }

  private modelSignalForRole(role: LlmRole) {
    switch (role) {
      case 'finance':
        return this.financeModelSignal;
      case 'chat':
        return this.chatModelSignal;
      case 'vision':
        return this.visionModelSignal;
    }
  }

  private setRoleModelSignal(role: LlmRole, model: string | null): void {
    this.modelSignalForRole(role).set(model);
  }
}

export type { LlmProviderId };
