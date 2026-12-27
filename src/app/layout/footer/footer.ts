import { Component } from '@angular/core';

import { APP_VERSION } from '../../../environments/build-version';

@Component({
  selector: 'app-footer',
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class Footer {
  protected readonly appVersion = APP_VERSION;
}
