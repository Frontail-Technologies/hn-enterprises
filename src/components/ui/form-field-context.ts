"use client";

import { createContext, useContext } from "react";

/** Set by a floating-label FormField: the id its <label> points at, for the one control inside it. */
export const FormFieldControlContext = createContext<string | undefined>(undefined);

export const useFormFieldControlId = () => useContext(FormFieldControlContext);
