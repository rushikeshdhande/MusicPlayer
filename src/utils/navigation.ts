import type { NavigationProp } from "@react-navigation/native";
import { showToast } from "./toast";

/**
 * Safe back navigation — only calls goBack() if there is actually a screen
 * to go back to. Prevents the "POP was not handled" dev warning when a
 * screen is the root of the stack.
 */
export const safeGoBack = (nav: NavigationProp<any> | any) => {
  try {
    if (nav?.canGoBack && nav.canGoBack()) {
      nav.goBack();
    }
  } catch (e) {
    console.log("[safeGoBack] error:", e);
  }
};

/**
 * Navigate to a route by name, walking up through parent navigators until one
 * that owns the route is found (e.g. Settings lives on the root stack but a
 * tab screen calls this). Returns false (and shows a toast) when no navigator
 * knows the route. Single shared copy — replaces the 4 inline versions.
 */
export const navigateToRoute = (nav: any, name: string): boolean => {
  let n: any = nav;
  while (n) {
    const names: string[] | undefined = n.getState?.()?.routeNames;
    if (names && names.includes(name)) {
      n.navigate(name);
      return true;
    }
    n = n.getParent?.();
  }
  showToast(`"${name}" screen is not registered in the navigator`);
  return false;
};
