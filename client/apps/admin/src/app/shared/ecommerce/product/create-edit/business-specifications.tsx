'use client';
import { useFormContext } from 'react-hook-form';
import { CreateProductInput } from '@/validators/create-product.schema';
import {
  specificationFieldsFor,
  specificationLabel,
  specificationOptions,
} from '@/utils/specification-fields';
export default function BusinessSpecifications() {
  const { register, watch } = useFormContext<CreateProductInput>();
  const fields = specificationFieldsFor(watch('type'));
  if (!fields.length) return null;
  return (
    <fieldset className="mb-6 space-y-4">
      <legend className="font-semibold">Product specifications</legend>
      <p className="text-sm text-gray-500">
        Generate Product fills verified specifications here. Review before
        saving. Leave unknown details blank; include measurement units.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const options = specificationOptions(field);
          const current = watch(`specifications.${field}`);
          const offList =
            options &&
            typeof current === 'string' &&
            current !== '' &&
            !options.includes(current)
              ? current
              : null;
          return (
            <label key={field} className="text-sm">
              <span className="mb-1 block">{specificationLabel(field)}</span>
              {options ? (
                <select
                  {...register(`specifications.${field}`)}
                  className="w-full rounded-md border border-gray-300 p-2"
                >
                  <option value="">Not recorded</option>
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                  {offList && <option value={offList}>{offList}</option>}
                </select>
              ) : (
                <textarea
                  {...register(`specifications.${field}`)}
                  maxLength={1000}
                  rows={2}
                  className="w-full rounded-md border border-gray-300 p-2"
                />
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
