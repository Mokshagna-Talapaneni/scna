"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useState } from "react";

type LoginFormValues = {
  patientId: string;
  dateOfBirth: string;
  pin: string;
};

export default function LoginPage() {
  const router = useRouter();
  const { register, handleSubmit } = useForm<LoginFormValues>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (data: LoginFormValues) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/patient/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: data.patientId,
          dob: data.dateOfBirth,
          pin: data.pin,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Unable to log in. Please try again.");
      }

      router.replace("/consent");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 className="page-title">Patient Information</h1>

      <p className="page-subtitle">
        Please enter your information to begin. If you are unsure, ask your
        clinician which ID to use.
      </p>

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="form-field">
          <label className="form-label" htmlFor="patientId">
            Patient ID (or Name)
          </label>
          <input
            id="patientId"
            className="form-input"
            placeholder="Enter your Patient ID (e.g., SL01)"
            {...register("patientId", { required: true })}
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="dob">
            Date of Birth
          </label>
          <input
            id="dob"
            type="date"
            className="form-input"
            {...register("dateOfBirth", { required: true })}
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="pin">
            4-digit PIN
          </label>
          <input
            id="pin"
            type="password"
            className="form-input"
            placeholder="Enter your 4-digit PIN"
            inputMode="numeric"
            pattern="[0-9]{4}"
            title="Please enter exactly 4 digits"
            maxLength={4}
            {...register("pin", { required: true })}
          />
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="button-row">
          <button type="submit" className="btn btn-primary">
            {loading ? "Signing in..." : "Continue"}
          </button>
        </div>
      </form>
    </div>
  );
}
