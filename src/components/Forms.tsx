"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, FileUp, KeyRound, LoaderCircle, UploadCloud } from "lucide-react";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Unable to sign in.");
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      setError("The server could not be reached. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label className="form-field">
        <span>Email address</span>
        <input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" required />
      </label>
      <label className="form-field">
        <span>Password</span>
        <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your administrator password" required />
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button className="button button-dark auth-submit" type="submit" disabled={loading}>
        {loading ? <LoaderCircle className="spin" size={16} /> : <KeyRound size={16} />}
        {loading ? "Checking credentials" : "Sign in"}
        {!loading ? <ArrowRight size={16} /> : null}
      </button>
    </form>
  );
}

export function UploadForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedName, setSelectedName] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const formData = new FormData(event.currentTarget);
      const response = await fetch("/api/admin/files", { method: "POST", body: formData });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "The file could not be uploaded.");
        return;
      }

      router.push(`/files/${result.slug}`);
      router.refresh();
    } catch {
      setError("The upload was interrupted. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="upload-form" onSubmit={handleSubmit}>
      <div className="upload-fields">
        <label className="form-field">
          <span>Title <i>Required</i></span>
          <input name="title" type="text" maxLength={160} placeholder="A name that is easy to recognise" required />
        </label>
        <label className="form-field">
          <span>Description <i>Optional</i></span>
          <textarea name="description" rows={4} maxLength={5000} placeholder="What is this file, and why are you keeping it?" />
        </label>
        <label className="form-field">
          <span>Tags <i>Optional</i></span>
          <input name="tags" type="text" maxLength={500} placeholder="linux, backup, tools, documents" />
          <small>Separate tags with commas. Up to 10 tags per file.</small>
        </label>
        <label className="form-field">
          <span>File <i>Required</i></span>
          <input name="file" type="file" className="visually-hidden" required onChange={(event) => setSelectedName(event.target.files?.[0]?.name || "")} />
          <span className="file-picker">
            <span className="file-picker-icon"><FileUp size={20} /></span>
            <span className="file-picker-copy">
              <strong>{selectedName || "Choose a file from your device"}</strong>
              <small>{selectedName ? "Ready to upload" : "Any file type is accepted"}</small>
            </span>
            <span className="file-picker-action">Browse <ArrowUpRight size={14} /></span>
          </span>
        </label>
      </div>

      <div className="upload-notice">
        <UploadCloud size={17} />
        <p>Uploaded files become publicly accessible. Do not add private or confidential material.</p>
      </div>

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="upload-actions">
        <button className="button button-dark" type="submit" disabled={loading}>
          {loading ? <LoaderCircle className="spin" size={16} /> : <UploadCloud size={16} />}
          {loading ? "Uploading file" : "Upload to archive"}
          {!loading ? <ArrowUpRight size={15} /> : null}
        </button>
        <button className="button button-light" type="reset" disabled={loading} onClick={() => setSelectedName("")}>Reset form</button>
      </div>
    </form>
  );
}
