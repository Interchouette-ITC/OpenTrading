// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ModalComponent } from '../modal/modal.component';
import {
  FeedbackModalService,
  FEEDBACK_SUBMIT_COOLDOWN_MS,
} from '../../core/shell/feedback-modal.service';
import {
  FeedbackService,
  type FeedbackCategory,
  type FeedbackSubmitPayload,
} from '../../core/shell/feedback.service';
import { LegalAcceptanceService } from '../../core/shell/legal-acceptance.service';
import { APP_VERSION } from '../../core/app-version';
import { deploymentContextLabel } from '../../core/shell/deployment-context.util';
import {
  FEEDBACK_ALLOWED_MIME_TYPES,
  FEEDBACK_COUNTDOWN_TICK_MS,
  FEEDBACK_MAX_ATTACHMENTS,
  FEEDBACK_MAX_FILE_BYTES,
} from '../../core/constants/feedback.constants';

interface FeedbackCategoryOption {
  id: FeedbackCategory;
  title: string;
  subtitle: string;
  placeholder: string;
}

interface AttachedFilePreview {
  file: File;
  objectUrl: string;
}

/** Modal form bound to FeedbackModalService open state. */
@Component({
  selector: 'app-feedback',
  standalone: true,
  imports: [ModalComponent],
  templateUrl: './feedback.component.html',
  styleUrl: './feedback.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeedbackComponent {
  protected readonly feedbackModal = inject(FeedbackModalService);
  private readonly feedbackApi = inject(FeedbackService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly legalContext = inject(LegalAcceptanceService).context;

  protected readonly categories: readonly FeedbackCategoryOption[] = [
    {
      id: 'idea',
      title: 'Idea',
      subtitle: 'Feature request',
      placeholder: 'Describe your idea…',
    },
    {
      id: 'bug',
      title: 'Bug',
      subtitle: 'Something is off',
      placeholder: 'Describe the issue…',
    },
    {
      id: 'urgent',
      title: 'Urgent',
      subtitle: "Can't use Open Trading",
      placeholder: "Describe what's blocking you…",
    },
  ];

  protected readonly category = signal<FeedbackCategory>('bug');
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly message = signal('');
  protected readonly attachments = signal<AttachedFilePreview[]>([]);
  protected readonly fileError = signal<string | null>(null);
  protected readonly submitError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly secondsUntilSend = signal(
    FEEDBACK_SUBMIT_COOLDOWN_MS / 1000,
  );

  protected readonly selectedCategory = computed(() =>
    this.categories.find((option) => option.id === this.category()),
  );

  protected readonly canSubmit = computed(
    () =>
      this.message().trim().length > 0 &&
      this.secondsUntilSend() === 0 &&
      !this.submitting(),
  );

  protected readonly deploymentContext = computed(() =>
    deploymentContextLabel(this.legalContext()),
  );

  private modalWasOpen = false;
  private countdownTimer: ReturnType<typeof setTimeout> | null = null;

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const open = this.feedbackModal.isOpen();
      if (open && !this.modalWasOpen) {
        untracked(() => {
          this.resetForm();
          this.syncSubmitCooldown();
        });
      }
      if (!open && this.modalWasOpen) {
        untracked(() => this.clearCountdown());
      }
      this.modalWasOpen = open;
    });

    this.destroyRef.onDestroy(() => {
      this.clearCountdown();
      this.revokeAttachmentUrls();
    });
  }

  protected onClose(): void {
    this.feedbackModal.close();
  }

  protected selectCategory(id: FeedbackCategory): void {
    this.category.set(id);
  }

  protected onMessageInput(value: string): void {
    this.message.set(value);
  }

  protected onNameInput(value: string): void {
    this.name.set(value);
  }

  protected onEmailInput(value: string): void {
    this.email.set(value);
  }

  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';

    if (files.length === 0) {
      return;
    }

    const current = this.attachments();
    const remaining = FEEDBACK_MAX_ATTACHMENTS - current.length;
    if (remaining <= 0) {
      this.fileError.set(`At most ${FEEDBACK_MAX_ATTACHMENTS} files allowed`);
      return;
    }

    const next = [...current];
    for (const file of files.slice(0, remaining)) {
      const error = this.validateFile(file);
      if (error) {
        this.fileError.set(error);
        return;
      }
      next.push({
        file,
        objectUrl: URL.createObjectURL(file),
      });
    }

    this.fileError.set(null);
    this.attachments.set(next);
  }

  protected removeAttachment(index: number): void {
    const current = [...this.attachments()];
    const [removed] = current.splice(index, 1);
    if (removed) {
      URL.revokeObjectURL(removed.objectUrl);
    }
    this.attachments.set(current);
    this.fileError.set(null);
  }

  protected async onSubmit(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }

    this.submitting.set(true);
    this.submitError.set(null);

    const payload: FeedbackSubmitPayload = {
      category: this.category(),
      message: this.message().trim(),
      ...this.optionalContactFields(),
      version: APP_VERSION,
      context: this.deploymentContext(),
      route: window.location.hash || undefined,
      attachments: await this.buildAttachmentPayload(),
    };

    this.feedbackApi
      .submit(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.revokeAttachmentUrls();
          this.feedbackModal.recordSuccessfulSubmit();
          this.feedbackModal.close();
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.submitError.set(this.formatSubmitError(err));
        },
      });
  }

  private resetForm(): void {
    this.category.set('bug');
    this.name.set('');
    this.email.set('');
    this.message.set('');
    this.revokeAttachmentUrls();
    this.attachments.set([]);
    this.fileError.set(null);
    this.submitError.set(null);
    this.submitting.set(false);
  }

  private syncSubmitCooldown(): void {
    const remainingMs = this.feedbackModal.cooldownRemainingMs();
    if (remainingMs <= 0) {
      this.secondsUntilSend.set(0);
      this.clearCountdown();
      return;
    }
    this.startCountdown(remainingMs);
  }

  private startCountdown(remainingMs: number): void {
    this.clearCountdown();
    const endsAt = Date.now() + remainingMs;

    const tick = (): void => {
      const msLeft = Math.max(0, endsAt - Date.now());
      this.secondsUntilSend.set(Math.ceil(msLeft / 1000));
      if (msLeft > 0) {
        this.countdownTimer = setTimeout(tick, FEEDBACK_COUNTDOWN_TICK_MS);
      }
    };

    tick();
  }

  private clearCountdown(): void {
    if (this.countdownTimer !== null) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private validateFile(file: File): string | null {
    if (!FEEDBACK_ALLOWED_MIME_TYPES.has(file.type)) {
      return 'Only PNG, JPEG, and GIF images are allowed';
    }
    if (file.size > FEEDBACK_MAX_FILE_BYTES) {
      return 'Each file must be 3 MB or smaller';
    }
    return null;
  }

  private optionalContactFields(): Pick<
    FeedbackSubmitPayload,
    'name' | 'email'
  > {
    const name = this.name().trim();
    const email = this.email().trim();
    return {
      ...(name ? { name } : {}),
      ...(email ? { email } : {}),
    };
  }

  private async buildAttachmentPayload(): Promise<
    FeedbackSubmitPayload['attachments']
  > {
    const items = this.attachments();
    if (items.length === 0) {
      return undefined;
    }

    const encoded = await Promise.all(
      items.map(async (item) => ({
        filename: this.attachmentFilename(item.file),
        mime_type: item.file.type,
        data_base64: await this.fileToBase64(item.file),
      })),
    );
    return encoded;
  }

  private attachmentFilename(file: File): string {
    const trimmed = file.name.trim();
    if (trimmed) {
      return trimmed;
    }
    switch (file.type) {
      case 'image/jpeg':
        return 'attachment.jpg';
      case 'image/gif':
        return 'attachment.gif';
      default:
        return 'attachment.png';
    }
  }

  private fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result !== 'string') {
          reject(new Error('Failed to read file'));
          return;
        }
        const comma = result.indexOf(',');
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error('Failed to read file'));
      };
      reader.readAsDataURL(file);
    });
  }

  private formatSubmitError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 503) {
        return 'Feedback is not configured on this installation';
      }
      const body = err.error as { error?: string } | null;
      if (body?.error) {
        return body.error;
      }
    }
    return 'Failed to send feedback. Please try again.';
  }

  private revokeAttachmentUrls(): void {
    for (const item of this.attachments()) {
      URL.revokeObjectURL(item.objectUrl);
    }
  }
}
