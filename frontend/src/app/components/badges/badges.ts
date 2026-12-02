import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const slug = (v: string) => v.toLowerCase().replace(/\s+/g, '-');

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [class]="'badge s-' + key()">{{ value() }}</span>`,
})
export class StatusBadge {
  value = input.required<string>();
  key = computed(() => slug(this.value()));
}

const LEVEL: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };

/** Priority is shown with colour AND a 1–4 bar glyph, so it never relies on colour alone. */
@Component({
  selector: 'app-priority-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge glyph" [class]="'badge glyph p-' + key()">
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      @for (n of bars; track n) {
        <rect [attr.x]="(n - 1) * 3" [attr.y]="12 - n * 3" width="2" [attr.height]="n * 3" rx="0.5"
          fill="currentColor" [attr.opacity]="n <= level() ? 1 : 0.25" />
      }
    </svg>{{ value() }}</span>`,
})
export class PriorityBadge {
  value = input.required<string>();
  key = computed(() => slug(this.value()));
  level = computed(() => LEVEL[this.key()] ?? 1);
  readonly bars = [1, 2, 3, 4];
}
