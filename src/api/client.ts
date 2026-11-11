import { ApiError, ApiErrorPayload, DEMO_USERS, DemoUser, Role } from '../types';

const STORAGE_KEY_USER = 'paypal_integrity_demo_user';

export function getCurrentDemoUser(): DemoUser {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_USER);
    if (saved) {
      const parsed = JSON.parse(saved);
      const match = DEMO_USERS.find((u) => u.id === parsed.id);
      if (match) return match;
    }
  } catch (e) {
    // fallback
  }
  return DEMO_USERS[0]; // Default to alice (requester)
}

export function setCurrentDemoUser(user: DemoUser): void {
  localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
  window.dispatchEvent(new Event('demo-user-changed'));
}

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers: customHeaders, ...fetchOptions } = options;

  let url = `${BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null) {
        searchParams.append(key, String(val));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString;
    }
  }

  const currentUser = getCurrentDemoUser();

  const headers = new Headers(customHeaders);
  if (!headers.has('Content-Type') && !(fetchOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-User', currentUser.id);
  headers.set('X-Role', currentUser.role);

  let response: Response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers,
    });
  } catch (netErr: any) {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      `Cannot connect to backend server at ${BASE_URL}. Ensure FastAPI is running on port 8000.`
    );
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  const contentType = response.headers.get('content-type');
  const isJson = contentType && contentType.includes('application/json');

  if (!response.ok) {
    let errorCode = `HTTP_${response.status}`;
    let errorMessage = `Request failed with status ${response.status} (${response.statusText})`;

    if (isJson) {
      try {
        const errorJson = (await response.json()) as ApiErrorPayload;
        if (errorJson.error) errorCode = errorJson.error;
        if (errorJson.message) errorMessage = errorJson.message;
      } catch (parseErr) {
        // use fallback
      }
    } else {
      try {
        const text = await response.text();
        if (text) errorMessage = text;
      } catch {
        // use fallback
      }
    }

    throw new ApiError(response.status, errorCode, errorMessage);
  }

  if (isJson) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}

