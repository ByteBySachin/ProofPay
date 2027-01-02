import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ClerkProvider } from '@clerk/react'
import App from './App.jsx'
import { ProfileProvider } from './context/ProfileContext.jsx'
import './index.css'

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim()
const rootElement = document.getElementById('root')

function MissingClerkConfiguration() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12 font-sans text-slate-900">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">P</span>
          <span className="text-xl font-bold tracking-tight">ProofPay</span>
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">Deployment configuration required</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">ProofPay is not configured yet</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          The Clerk publishable key was not provided to this frontend build. Add the public Clerk key to the Vercel project environment and redeploy to enable sign-in and the workspace.
        </p>
        <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50 p-4">
          <p className="text-sm font-semibold text-slate-800">Required environment variable</p>
          <code className="mt-2 block break-all text-sm text-blue-800">VITE_CLERK_PUBLISHABLE_KEY</code>
          <p className="mt-2 text-xs leading-5 text-slate-600">Set it for the Production environment in Vercel, then trigger a new deployment. Use the publishable key from your Clerk application; never put the Clerk secret key in frontend variables.</p>
        </div>
        <p className="mt-6 text-xs text-slate-500">This message is shown only when the required public key is missing. No credentials are displayed.</p>
      </section>
    </main>
  )
}

if (rootElement) {
  createRoot(rootElement).render(
    clerkPubKey ? (
      <StrictMode>
        <ClerkProvider publishableKey={clerkPubKey}>
          <ProfileProvider>
            <App />
          </ProfileProvider>
        </ClerkProvider>
      </StrictMode>
    ) : (
      <MissingClerkConfiguration />
    ),
  )
}
