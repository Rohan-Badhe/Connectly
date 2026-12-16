"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import {
  AppearanceSettings,
  CallNotificationSettings,
  InstallAppSettings,
  PrivacyLockSettings,
} from "@/components/chat/settings-panels";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { fieldLabelClass, inputClass, primaryButtonClass, textareaClass } from "@/components/ui/styles";
import { AVATAR_ACCEPT, AVATAR_MIME_TYPES, MAX_AVATAR_BYTES } from "@/lib/constants";
import { errorMessage, updateProfile, uploadAvatar } from "@/lib/data";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProfileModal({
  profile,
  onClose,
  onSaved,
  onLockNow,
}: {
  profile: Profile;
  onClose: () => void;
  onSaved: (profile: Profile) => void;
  onLockNow: () => void;
}) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);

    if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.type)) {
      setError("Choose a JPG, PNG, WebP, or GIF image.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Profile photos must be 2 MB or smaller.");
      return;
    }

    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(null);

    const cleanName = displayName.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanBio = bio.trim();

    if (cleanName.length < 2 || cleanName.length > 60) {
      setError("Display name must be between 2 and 60 characters.");
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setError("Username must be 3–24 characters: lowercase letters, numbers, or underscores.");
      return;
    }
    if (cleanBio.length > 160) {
      setError("Bio must be 160 characters or fewer.");
      return;
    }

    setSaving(true);
    try {
      let avatarUrl = profile.avatar_url;
      if (avatarFile) {
        avatarUrl = await uploadAvatar(profile.id, avatarFile);
      }

      const updated = await updateProfile(profile.id, {
        display_name: cleanName,
        username: cleanUsername,
        bio: cleanBio,
        avatar_url: avatarUrl,
      });

      onSaved(updated);
      toast.success("Profile updated");
      onClose();
    } catch (caught) {
      setError(errorMessage(caught, "Could not save your profile."));
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Your profile"
      description="This is how other members see you in conversations."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && <FormAlert>{error}</FormAlert>}

        <div className="flex items-center gap-4 rounded-[22px] border border-ink/[0.07] bg-paper/60 p-4">
          <Avatar
            name={displayName.trim() || profile.display_name}
            src={avatarPreview ?? profile.avatar_url}
            size="xl"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">Profile photo</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink/45">
              JPG, PNG, WebP, or GIF. Up to 2 MB.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-card px-3 text-xs font-semibold text-ink shadow-sm ring-1 ring-ink/[0.08] transition hover:bg-paper focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20"
              >
                <Camera size={14} /> {avatarPreview ? "Choose another" : "Upload photo"}
              </button>
              {avatarPreview && (
                <button
                  type="button"
                  onClick={() => {
                    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
                    setAvatarPreview(null);
                    setAvatarFile(null);
                  }}
                  className="text-xs font-medium text-ink/45 underline decoration-ink/20 underline-offset-4 hover:text-ink"
                >
                  Remove
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={AVATAR_ACCEPT}
              onChange={handleAvatarChange}
              className="hidden"
              aria-label="Upload profile photo"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-name" className={fieldLabelClass}>
              Display name
            </label>
            <input
              id="profile-name"
              type="text"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={60}
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="profile-username" className={fieldLabelClass}>
              Username
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-ink/35">
                @
              </span>
              <input
                id="profile-username"
                type="text"
                value={username}
                onChange={(event) =>
                  setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                }
                maxLength={24}
                autoCapitalize="none"
                spellCheck={false}
                className={`${inputClass} pl-8`}
                required
              />
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="profile-bio" className="text-[13px] font-medium text-ink/70">
              Bio <span className="font-normal text-ink/35">(optional)</span>
            </label>
            <span
              className={cn(
                "text-[11px]",
                bio.length > 140 ? "text-amber-600" : "text-ink/35",
              )}
            >
              {bio.length}/160
            </span>
          </div>
          <textarea
            id="profile-bio"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            maxLength={160}
            rows={3}
            placeholder="A line about you"
            className={`${textareaClass} resize-none`}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex h-11 items-center rounded-2xl px-4 text-sm font-semibold text-ink/55 transition hover:bg-ink/[0.05] hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={16} />}
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>

      <div className="mt-6 space-y-6 border-t border-ink/[0.07] pt-6">
        <AppearanceSettings />
        <PrivacyLockSettings userId={profile.id} onLockNow={onLockNow} />
        <CallNotificationSettings />
        <InstallAppSettings />
      </div>
    </Modal>
  );
}
