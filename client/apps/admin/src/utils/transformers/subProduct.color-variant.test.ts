import { describe, expect, it } from 'vitest';
import { subProductFormSchema } from '@/validators/sub-product.schema';
import { transformBackendToForm, transformFormData } from './subProduct.transformer';

type FormInput = Parameters<typeof transformFormData>[0];

const savedListing = {
  _id: 'sp1',
  sku: 'TEE-1',
  product: { _id: '507f1f77bcf86cd799439011', name: 'Tee', type: 'apparel' },
  costPrice: 5000,
  sizes: [
    {
      _id: 'size-m-red',
      size: 'm',
      colorName: 'Red',
      colorHexCode: '#C81E1E',
      optionName: 'Slim fit',
      image: { url: 'https://cdn.example.com/red.png', alt: 'Red tee' },
      imageScope: 'color',
      sellingPrice: 9000,
    },
  ],
};

describe('colour swatch + variant round trip', () => {
  it('loads every saved variant field into the edit form', () => {
    const size = transformBackendToForm(savedListing).subProductData.sizes[0];
    expect(size).toMatchObject({
      colorName: 'Red',
      colorHexCode: '#C81E1E',
      optionName: 'Slim fit',
      image: { url: 'https://cdn.example.com/red.png', alt: 'Red tee' },
      imageScope: 'color',
    });
  });

  it('sends edited swatch values to the server', () => {
    const form = transformBackendToForm(savedListing);
    form.subProductData.sizes[0].colorName = ' Navy ';
    form.subProductData.sizes[0].colorHexCode = '#1f2a44';
    const parsed = subProductFormSchema.parse(form);
    const size = transformFormData(parsed as unknown as FormInput).sizes[0];
    expect(size).toMatchObject({ _id: 'size-m-red', colorName: 'Navy', colorHexCode: '#1F2A44', optionName: 'Slim fit' });
  });

  it('sends explicit clears instead of dropping emptied fields', () => {
    const form = transformBackendToForm(savedListing);
    form.subProductData.sizes[0].colorName = '';
    form.subProductData.sizes[0].colorHexCode = '#1F2';
    const size = transformFormData(subProductFormSchema.parse(form) as unknown as FormInput).sizes[0];
    const wire = JSON.parse(JSON.stringify(size));
    expect(wire).toHaveProperty('colorName', '');
    expect(wire).toHaveProperty('colorHexCode', null);
  });
});
