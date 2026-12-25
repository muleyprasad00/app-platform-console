import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-alert-message',
  templateUrl: './alert-message.html',
  styleUrl: './alert-message.scss',
})
export class AlertMessage {
  readonly type = input<'error' | 'success'>('error');
  readonly message = input('');
  readonly dismissible = input(true);
  readonly dismissed = output<void>();

  protected onDismiss(): void {
    this.dismissed.emit();
  }
}
