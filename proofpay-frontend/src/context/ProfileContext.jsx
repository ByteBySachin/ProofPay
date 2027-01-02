import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react'
import { useAuth, useClerk, useUser } from '@clerk/react'

const ProfileContext = createContext(null)

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/, '')

const PENDING_ONBOARDING_STORAGE_KEY = 'proofpay_pending_onboarding'

const EMPTY_PROFILE = {
  id: '',
  clerkUserId: '',
  fullName: '',
  email: '',
  phone: '',
  avatar: '',
  businessId: '',
  businessName: '',
  businessEmail: '',
  businessType: 'Wholesale / Distribution',
  businessAddress: '',
  city: '',
  role: 'owner',
  needsOnboarding: false,
  createdAt: '',
}

const DEFAULT_PREFERENCES = {
  language: 'English',
  timezone: 'Asia/Kolkata',
  emailUpdates: true,
  invoiceAlerts: true,
  productUpdates: false,
  twoFactor: false,
}

function readStorage(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? { ...fallback, ...JSON.parse(saved) } : fallback
  } catch {
    return fallback
  }
}

function readPendingOnboarding() {
  try {
    const raw = sessionStorage.getItem(PENDING_ONBOARDING_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function savePendingOnboarding(data) {
  try {
    sessionStorage.setItem(PENDING_ONBOARDING_STORAGE_KEY, JSON.stringify(data))
  } catch {
    /* ignore storage failures */
  }
}

export function clearPendingOnboarding() {
  try {
    sessionStorage.removeItem(PENDING_ONBOARDING_STORAGE_KEY)
  } catch {
    /* ignore storage failures */
  }
}

/**
 * Build a profile object from the user data returned by the backend.
 * Falls back gracefully if fields are missing.
 */
function userToProfile(user) {
  return {
    id: user.id || user._id || '',
    clerkUserId: user.clerkUserId || '',
    fullName: user.name || user.fullName || '',
    email: user.email || '',
    phone: user.phone || '',
    avatar: user.avatar || '',
    businessId: user.businessId || '',
    businessName: user.businessName || '',
    businessEmail: user.businessEmail || user.email || '',
    businessType: user.businessType || 'Wholesale / Distribution',
    businessAddress: user.businessAddress || user.address || '',
    city: user.city || '',
    role: user.role || 'owner',
    needsOnboarding: Boolean(user.needsOnboarding || !user.businessId),
    createdAt: user.createdAt || '',
  }
}

export function ProfileProvider({ children }) {
  const { isLoaded: isClerkLoaded, isSignedIn, userId: clerkUserId, getToken } = useAuth()
  const { user: clerkUser } = useUser()
  const { signOut: clerkSignOut } = useClerk()

  const [profile, setProfile] = useState(() => {
    const stored = readStorage('proofpay-profile', null)
    if (stored && stored.fullName) return { ...EMPTY_PROFILE, ...stored }
    return EMPTY_PROFILE
  })

  const [preferences, setPreferences] = useState(() =>
    readStorage('proofpay-preferences', DEFAULT_PREFERENCES)
  )

  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  const [profileReady, setProfileReady] = useState(false)
  const [error, setError] = useState('')
  const syncedUserRef = useRef(null)

  const getAuthToken = useCallback(async () => {
    if (!isSignedIn) return null
    return getToken()
  }, [isSignedIn, getToken])

  const applyServerUser = useCallback((serverUser, serverNeedsOnboarding) => {
    const mapped = userToProfile({
      ...serverUser,
      needsOnboarding:
        serverNeedsOnboarding !== undefined
          ? serverNeedsOnboarding
          : !serverUser.businessId,
    })
    setProfile(mapped)
    setNeedsOnboarding(mapped.needsOnboarding)
    setProfileReady(true)
    localStorage.setItem('proofpay-profile', JSON.stringify(mapped))
    localStorage.setItem('proofpay_user', JSON.stringify(serverUser))
    return mapped
  }, [])

  /**
   * Synchronize the authenticated Clerk user with MongoDB User & Business records.
   */
  const syncProfile = useCallback(
    async (explicitOnboarding = null) => {
      if (!isSignedIn) return null

      setSyncing(true)
      setError('')

      try {
        const token = await getToken()
        if (!token) {
          return null
        }

        const pending = explicitOnboarding || readPendingOnboarding() || {}
        const fallbackClerkName = [clerkUser?.firstName, clerkUser?.lastName]
          .filter(Boolean)
          .join(' ')
          .trim()

        const payload = {
          name: (pending.fullName || pending.name || fallbackClerkName || '').trim(),
          businessName: (pending.businessName || '').trim(),
          businessType: (pending.businessType || '').trim(),
          businessAddress: (pending.businessAddress || '').trim(),
        }

        const res = await fetch(`${API_BASE_URL}/api/auth/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        })

        const data = await res.json().catch(() => ({}))

        if (!res.ok || !data.success || !data.user) {
          setError(data.message || 'Unable to synchronize your account.')
          setProfileReady(true)
          return null
        }

        clearPendingOnboarding()
        return applyServerUser(data.user, data.needsOnboarding)
      } catch {
        setError('Unable to connect to the server.')
        setProfileReady(true)
        return null
      } finally {
        setSyncing(false)
      }
    },
    [isSignedIn, getToken, clerkUser, applyServerUser]
  )

  /**
   * Fetch the authenticated user's profile from the backend using Clerk session token.
   */
  const fetchProfile = useCallback(async () => {
    if (!isSignedIn) return null

    setLoading(true)
    setError('')

    try {
      const token = await getToken()
      if (!token) return null

      const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (res.status === 401) {
        setError('Session expired. Please sign in again.')
        return null
      }

      const data = await res.json().catch(() => ({}))

      if (data.success && data.user) {
        return applyServerUser(data.user, data.needsOnboarding)
      } else {
        setError(data.message || 'Unable to load profile')
        return null
      }
    } catch {
      setError('Unable to connect to the server.')
      return null
    } finally {
      setLoading(false)
    }
  }, [isSignedIn, getToken, applyServerUser])

  /**
   * Complete workspace business onboarding for new Clerk users (e.g., Google OAuth or sign-in-first users).
   */
  const completeBusinessOnboarding = useCallback(
    async ({ fullName, businessName, businessType, businessAddress }) => {
      if (!isSignedIn) {
        return { success: false, message: 'Please sign in first.' }
      }

      const token = await getToken()
      if (!token) {
        return { success: false, message: 'Session unavailable. Please try again.' }
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/onboarding`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fullName,
            businessName,
            businessType,
            businessAddress,
          }),
        })

        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.success || !data.user) {
          return {
            success: false,
            message: data.message || 'Unable to set up your business workspace.',
          }
        }

        clearPendingOnboarding()
        const mapped = applyServerUser(data.user, false)
        return { success: true, user: mapped }
      } catch (err) {
        return {
          success: false,
          message: err.message || 'Network error completing workspace setup.',
        }
      }
    },
    [isSignedIn, getToken, applyServerUser]
  )

  // React to Clerk auth lifecycle transitions automatically
  useEffect(() => {
    if (!isClerkLoaded) return

    if (!isSignedIn || !clerkUserId) {
      syncedUserRef.current = null
      setProfile(EMPTY_PROFILE)
      setNeedsOnboarding(false)
      setProfileReady(true)
      localStorage.removeItem('proofpay_token')
      localStorage.removeItem('proofpay_user')
      localStorage.removeItem('proofpay-profile')
      return
    }

    if (syncedUserRef.current !== clerkUserId) {
      syncedUserRef.current = clerkUserId
      setProfileReady(false)
      void syncProfile()
    }
  }, [isClerkLoaded, isSignedIn, clerkUserId, syncProfile])

  useEffect(() => {
    if (isSignedIn && profile.id) {
      localStorage.setItem('proofpay-profile', JSON.stringify(profile))
    }
  }, [isSignedIn, profile])

  useEffect(() => {
    localStorage.setItem('proofpay-preferences', JSON.stringify(preferences))
  }, [preferences])

  function updateProfile(changes) {
    setProfile((current) => ({
      ...current,
      ...changes,
    }))
  }

  const saveProfile = useCallback(
    async (changes) => {
      setProfile((current) => {
        const updated = { ...current, ...changes }
        localStorage.setItem('proofpay-profile', JSON.stringify(updated))
        return updated
      })

      if (!isSignedIn) {
        return { success: false, message: 'Authentication required' }
      }

      try {
        const token = await getToken()
        if (!token) {
          return { success: false, message: 'Unable to acquire session token' }
        }

        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fullName: changes.fullName,
            phone: changes.phone,
            avatar: changes.avatar,
            businessName: changes.businessName,
            businessEmail: changes.businessEmail,
            businessType: changes.businessType,
            businessAddress: changes.businessAddress,
          }),
        })

        const data = await res.json().catch(() => ({}))
        if (res.ok && data.success && data.user) {
          const mapped = applyServerUser(data.user, data.needsOnboarding)
          return { success: true, user: mapped }
        } else {
          return {
            success: false,
            message: data.message || 'Failed to update profile',
          }
        }
      } catch (err) {
        return {
          success: false,
          message: err.message || 'Network error updating profile',
        }
      }
    },
    [isSignedIn, getToken, applyServerUser]
  )

  function updatePreferences(changes) {
    setPreferences((current) => ({
      ...current,
      ...changes,
    }))
  }

  const signOutUser = useCallback(async () => {
    syncedUserRef.current = null
    clearPendingOnboarding()
    localStorage.removeItem('proofpay_token')
    localStorage.removeItem('proofpay_user')
    localStorage.removeItem('proofpay-profile')
    localStorage.removeItem('proofpay-preferences')
    setProfile(EMPTY_PROFILE)
    setNeedsOnboarding(false)

    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, { method: 'POST' })
    } catch {
      /* ignore network failure during sign-out */
    }

    await clerkSignOut()
  }, [clerkSignOut])

  return (
    <ProfileContext.Provider
      value={{
        profile,
        updateProfile,
        saveProfile,
        preferences,
        updatePreferences,
        loading,
        syncing,
        profileReady,
        needsOnboarding,
        error,
        fetchProfile,
        syncProfile,
        completeBusinessOnboarding,
        getAuthToken,
        signOutUser,
      }}
    >
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() {
  const context = useContext(ProfileContext)

  if (!context) {
    throw new Error('useProfile must be used inside ProfileProvider')
  }

  return context
}
