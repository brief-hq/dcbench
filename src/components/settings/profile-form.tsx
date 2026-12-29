"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveProfileSettings } from "@/lib/api/settings";
import {
  toastSaveSuccess,
  toastValidationError,
  toastServerError,
} from "@/lib/toast";

interface ProfileFormProps {
  initialName: string;
  initialEmail: string;
  initialTimezone: string;
}

export function ProfileForm({
  initialName,
  initialEmail,
  initialTimezone,
}: ProfileFormProps) {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const result = await saveProfileSettings({ name, email, timezone });

      if (result.outcome === "success") {
        toastSaveSuccess(
          "Settings saved",
          "Your profile changes took effect immediately."
        );
      } else if (result.outcome === "validation-error") {
        toastValidationError(result.message, result.code);
      } else {
        toastServerError(result.code);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="timezone">Timezone</Label>
        <Input
          id="timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          placeholder="UTC"
        />
      </div>

      {/* variant="primary" because this is a mutation (saving profile changes) */}
      <Button variant="primary" onClick={handleSave} disabled={saving}>
        {saving ? "Saving..." : "Save Changes"}
      </Button>
    </div>
  );
}
