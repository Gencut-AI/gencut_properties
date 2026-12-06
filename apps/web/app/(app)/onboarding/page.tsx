import { getBusinessProfile } from '@gencut/services';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { db } from '../../../lib/db.ts';
import { requireSession } from '../../../lib/session.ts';
import { ProfileForm } from '../_profile-form/profile-form.tsx';
import { profileToFormValues } from '../_profile-form/values.ts';

export const metadata: Metadata = { title: 'Set up your business' };

export default async function OnboardingPage() {
  const { ctx, workspace } = await requireSession();
  if (await getBusinessProfile(db(), ctx, workspace.workspaceId)) redirect('/home');

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="display text-4xl font-bold">Where should GenCut look?</h1>
      <p className="mt-3 max-w-[56ch] text-ink-soft">
        Your name, your brokerage and the ZIP codes you work. That is all GenCut needs to start finding owners likely to sell; it signs
        every letter with these details.
      </p>
      <div className="mt-10">
        <ProfileForm initial={profileToFormValues(null)} submitLabel="Find my first leads" next="/home" quick />
      </div>
    </div>
  );
}
