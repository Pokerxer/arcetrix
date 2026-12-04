import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import {
  EMPTY_BANNER_FORM,
  bannerFormValues,
  bannerLinkedTarget,
} from './form-data';
import { StatusVisibilitySection } from './form-sections-settings';
import { ContentPositionControl, PlacementControls } from './placement-controls';
import { PopupPreview } from './popup-preview';
const props = {
  formData: {
    ...EMPTY_BANNER_FORM,
    status: 'draft' as const,
    visibleTo: 'all' as const,
    isActive: false,
    isGlobal: false,
  },
  set: () => {},
  deviceTargeting: { desktop: true, mobile: true, tablet: true },
  setDeviceTargeting: () => {},
};
test('tenant editor explains store ownership and hides the platform global toggle', () => {
  const html = renderToStaticMarkup(
    <StatusVisibilitySection {...props} canManageGlobal={false} />
  );
  expect(html).not.toContain('Global Banner');
  expect(html).toContain('Only your store');
});

test('platform editor retains the global banner control', () => {
  const html = renderToStaticMarkup(
    <StatusVisibilitySection {...props} canManageGlobal />
  );
  expect(html).toContain('Global Banner');
  expect(html).not.toContain('Only your store');
});
test('legacy unsupported audience remains visible with an explanation', () => {
  const html = renderToStaticMarkup(
    <StatusVisibilitySection {...props} formData={{ ...props.formData, visibleTo: 'vip' }} />
  );
  expect(html).toContain('VIP Customers');
  expect(html).toContain('The storefront does not show banners for this saved audience.');
});
test('storefront slot, order and content position are separate saved values', () => {
  const formData = { ...props.formData, placement: 'category_top' as const, displayOrder: 4, contentPosition: 'top-right' as const };
  const html = renderToStaticMarkup(<>
    <PlacementControls {...props} formData={formData} />
    <ContentPositionControl {...props} formData={formData} />
  </>);
  expect(html).toContain('Above category and subcategory items');
  expect(html).toContain('checked="" value="category_top"');
  expect(html).toContain('checked="" value="top-right"');
  expect(html).toContain('value="4"');
});
test('popup corner selection is reflected in the preview independently of banner content position', () => {
  const html = renderToStaticMarkup(
    <PopupPreview formData={{ ...props.formData, title: 'Wine offer', placement: 'popup', contentPosition: 'top-right',
      popup: { ...props.formData.popup, variant: 'slide_in', position: 'bottom-left' } }} />
  );
  expect(html).toContain('data-popup-layout="slide_in" data-popup-position="bottom-left"');
});

test('editing preserves zero styling values, inactive status and mobile images', () => {
  const values = bannerFormValues({
    _id: 'banner',
    gradientIntensity: 0,
    blurIntensity: 0,
    isActive: false,
    status: 'paused',
    mobileImage: { url: 'https://example.com/mobile.png' },
  } as Parameters<typeof bannerFormValues>[0]);
  expect(values.gradientIntensity).toBe(0);
  expect(values.blurIntensity).toBe(0);
  expect(values.isActive).toBe(false);
  expect(values.status).toBe('paused');
  expect(values.mobileImage?.url).toBe('https://example.com/mobile.png');
  expect(
    bannerLinkedTarget(undefined, 'product', 'product', '/product/test-wine')
  ).toEqual({ _id: 'test-wine', name: 'test wine' });
});
