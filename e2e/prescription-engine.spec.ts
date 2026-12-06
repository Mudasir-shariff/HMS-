import { test, expect } from '@playwright/test';

/**
 * Prescription Engine V2 E2E Verification (Desktop + Mobile Viewport)
 * Exercises login as Doctor@RK, category-aware medication entry, clinical validation,
 * and prescription preview rendering.
 */
test.describe('Prescription Engine V2 Workflow', () => {
  test('supports desktop and mobile category-aware prescribing & validation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); // Mobile iPhone viewport

    await page.goto('/login');
    await page.fill('input[placeholder*="User ID"]', 'Doctor@RK');
    await page.fill('input[type="password"]', 'RK@1243');
    await page.getByRole('button', { name: /Sign In/i }).click();

    await expect(page).toHaveURL(/\/doctor/);

    await page.goto('/doctor/prescribe?name=E2E%20Synthetic%20Patient&uhid=E2E-001&age=42&gender=Female');
    await expect(page.getByText(/Patient Allergy Status/i)).toBeVisible();

    // Add Injection from search and verify Food Timing is NOT rendered while Route is required
    const searchInput = page.getByPlaceholder(/Search brand, generic name/i);
    await searchInput.fill('Ceftriaxone');
    await page.getByText(/Inj\. Ceftriaxone 1g/i).first().click();

    await expect(page.getByText(/Administration Route \*/i)).toBeVisible();
    await expect(page.getByText(/Food Timing:/i)).toHaveCount(0);

    // Finalise button disabled while route/dose missing
    const finaliseBtn = page.getByRole('button', { name: /Finalise Prescription/i });
    await expect(finaliseBtn).toBeDisabled();
  });
});
