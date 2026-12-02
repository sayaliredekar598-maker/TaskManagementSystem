import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnInit,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TaskStore } from '../../core/task.store';
import { TASK_PRIORITIES, TASK_STATUSES, TaskPayload } from '../../models/task.model';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-task-form',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-form.html',
})
export class TaskForm implements OnInit, AfterViewInit {
  protected readonly store = inject(TaskStore);
  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');

  readonly statuses = TASK_STATUSES;
  readonly priorities = TASK_PRIORITIES;

  readonly formData = signal<TaskPayload>({
    title: '',
    description: '',
    status: 'To Do',
    priority: 'Medium',
    assigned_to: '',
    due_date: null,
  });
  readonly titleError = signal('');
  readonly maxTitle = 200;

  ngOnInit(): void {
    const t = this.store.editing();
    if (t) {
      this.formData.set({
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        assigned_to: t.assigned_to,
        due_date: t.due_date,
      });
    }
  }

  ngAfterViewInit(): void {
    this.titleInput()?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!this.store.saving()) this.store.closeForm();
  }

  update<K extends keyof TaskPayload>(key: K, value: TaskPayload[K]): void {
    this.formData.update((d) => ({ ...d, [key]: value }));
    if (key === 'title' && this.titleError()) this.validateTitle();
  }

  /** Returns true when the title is valid; otherwise sets an inline error. */
  private validateTitle(): boolean {
    const title = this.formData().title.trim();
    if (!title) {
      this.titleError.set('Title is required.');
    } else if (title.length > this.maxTitle) {
      this.titleError.set(`Title cannot be longer than ${this.maxTitle} characters.`);
    } else {
      this.titleError.set('');
    }
    return !this.titleError();
  }

  submit(): void {
    const data = this.formData();
    if (!this.validateTitle()) {
      this.titleInput()?.nativeElement.focus();
      return;
    }
    this.store.save({
      ...data,
      title: data.title.trim(),
      assigned_to: data.assigned_to.trim(),
      due_date: data.due_date || null,
    });
  }
}
