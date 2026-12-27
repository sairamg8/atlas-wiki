import type { DocRecord } from '@affine/core/modules/doc';
import clsx from 'clsx';

import { SystemPropertyTypes } from '../../system-property-types';
import { listHideCreated, listSystemProperty } from './doc-list-item.css';

/**
 * Atlas: an inline system property (a date column) in the list view. On
 * phones only the "updated" date fits beside the title, so "created" hides
 * when the list is narrow.
 */
export const ListSystemProperty = ({
  doc,
  type,
}: {
  doc: DocRecord;
  type: string;
}) => {
  const Property = SystemPropertyTypes[type]?.docListProperty;
  if (!Property) {
    return null;
  }
  return (
    <div
      className={clsx(
        listSystemProperty,
        type === 'createdAt' && listHideCreated
      )}
    >
      <Property doc={doc} />
    </div>
  );
};
