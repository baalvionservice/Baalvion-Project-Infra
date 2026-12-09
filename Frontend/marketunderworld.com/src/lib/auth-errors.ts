// Centralized auth error formatter for UI

// `fallback` is shown when the error carries no message of its own.
export function friendlyAuthError(error: any, fallback = "Something went wrong"): string {
  if (!error) return fallback;

  const message =
    error?.response?.data?.message ||
    error?.message ||
    error?.error ||
    fallback;

  // Map common backend errors to clean UI messages
  const map: Record<string, string> = {
    "Invalid credentials": "Incorrect email or password",
    "User not found": "Account does not exist",
    "Token expired": "Session expired, please login again",
    "Unauthorized": "You are not authorized",
    "Network Error": "Check your internet connection",
  };

  return map[message] || message;
}