import type { DocsService } from '@affine/core/modules/doc';
import { Service } from '@toeverything/infra';
import { map, type Observable } from 'rxjs';

import type { FilterProvider } from '../../provider';
import type { FilterParams } from '../../types';

/** Atlas: canvases, the docs that live in the Canvas section (modules/canvas). */
export class CanvasFilterProvider extends Service implements FilterProvider {
  constructor(private readonly docsService: DocsService) {
    super();
  }

  filter$(params: FilterParams): Observable<Set<string>> {
    const wanted = params.value === 'true';
    return this.docsService.propertyValues$('isCanvas').pipe(
      map(values => {
        const match = new Set<string>();
        for (const [id, value] of values) {
          if (!!value === wanted) match.add(id);
        }
        return match;
      })
    );
  }
}
