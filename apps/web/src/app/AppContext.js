import { createContext, useContext } from 'react';

/**
 * Session and cross-page UI state:
 *   U, signOut          logged-in employee (null when login is not set up)
 *   route, go(view,sub) navigation
 *   draft, setDraft     bill being created or edited (survives navigation)
 *   focusCustomer       customer opened in the dashboard statement
 *   L(key)              button / menu label with user overrides
 *   toast(msg)          notification
 *   run(result)         apply a domain result: toast error/message, commit keys. Returns result.ok
 */
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
