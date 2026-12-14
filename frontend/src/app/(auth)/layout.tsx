import React from "react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sg-auth-viewport">
      <main className="sg-auth-shell">
        {children}
      </main>
    </div>
  );
}
