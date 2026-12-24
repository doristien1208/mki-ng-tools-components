import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface ApiRow {
  readonly name: string;
  readonly type: string;
  readonly defaultValue?: string;
  readonly description: string;
}

@Component({
  selector: 'site-api-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-wrap">
      <table class="api-table">
        <thead>
          <tr>
            <th>{{ nameLabel() }}</th>
            <th>{{ typeLabel() }}</th>
            @if (showDefault()) {
              <th>DEFAULT</th>
            }
            <th>DESCRIPTION</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.name) {
            <tr>
              <td class="col-name"><code>{{ row.name }}</code></td>
              <td class="col-type"><code>{{ row.type }}</code></td>
              @if (showDefault()) {
                <td class="col-default">
                  @if (row.defaultValue) {
                    <code>{{ row.defaultValue }}</code>
                  } @else {
                    <span class="muted">-</span>
                  }
                </td>
              }
              <td class="col-desc">{{ row.description }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .table-wrap {
      margin: 0.75rem 0 1.5rem;
      overflow-x: auto;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }

    .api-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
    }

    .api-table th {
      padding: 0.55rem 0.75rem;
      text-align: left;
      font: 700 10px / 1.2 var(--site-font-pixel);
      color: var(--site-muted);
      background: var(--site-surface-muted);
      border-bottom: 2px solid var(--site-border);
      white-space: nowrap;
    }

    .api-table td {
      padding: 0.55rem 0.75rem;
      border-bottom: 1px solid var(--site-border-soft);
      vertical-align: top;
    }

    .api-table tbody tr:last-child td {
      border-bottom: 0;
    }

    .col-name {
      max-width: 280px;
    }

    .col-name code {
      display: inline-block;
      max-width: 100%;
      font-weight: 600;
      color: var(--site-ink);
      white-space: normal;
      word-break: normal;
      overflow-wrap: break-word;
    }

    .col-type {
      min-width: 150px;
    }

    .col-type code {
      display: inline-block;
      max-width: 100%;
      color: var(--site-muted);
      white-space: normal;
      word-break: normal;
      overflow-wrap: break-word;
    }

    .col-default {
      white-space: nowrap;
    }

    .col-desc {
      color: var(--site-muted);
      min-width: 220px;
    }

    .muted {
      color: var(--site-muted);
    }
  `,
})
export class ApiTableComponent {
  readonly rows = input.required<readonly ApiRow[]>();
  readonly nameLabel = input<string>('NAME');
  readonly typeLabel = input<string>('TYPE');
  readonly showDefault = input<boolean>(true);
}
