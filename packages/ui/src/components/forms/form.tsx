/** @aiPurpose Connect React Hook Form fields, descriptions and readable semantic error feedback. */
"use client"



import * as React from "react"
import { useRender } from "@base-ui/react/use-render"

import {
  Controller,
  ControllerProps,
  FieldPath,
  FieldValues,
  FormProvider,
  useFormContext,
} from "react-hook-form"

import { cn } from "@xsaas/ui/lib/utils.ts"
import { Label } from "@xsaas/ui/components/forms/label.tsx"


const FormValidationContext = React.createContext<(message: string) => string>((message) => message)

/** @aiPurpose Inject the caller's error formatter without coupling forms to product catalogs.
 * @aiUsage Wrap forms with the feature-owned formatter; unprovided messages display verbatim. */
export function FormValidationProvider({ formatMessage, children }: { formatMessage: (message: string) => string; children: React.ReactNode }) {
  return <FormValidationContext value={formatMessage}>{children}</FormValidationContext>
}

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Provide the React Hook Form methods through Form; this is the existing FormProvider, not a request boundary. */
const Form = FormProvider

type FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>
> = {
  name: TName
}

const FormFieldContext = React.createContext<FormFieldContextValue>(
  {} as FormFieldContextValue
)

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Bind a named React Hook Form field through Controller before composing FormItem and its label/control/message slots. */
const FormField = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>
>({
  ...props
}: ControllerProps<TFieldValues, TName>) => {
  const fieldContextValue = React.useMemo(() => ({ name: props.name }), [props.name])

  return (
    <FormFieldContext.Provider value={fieldContextValue}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  )
}

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Read field IDs and validation state only within the React Hook Form FormField/FormItem composition. */
const useFormField = () => {
  const fieldContext = React.useContext(FormFieldContext)
  const itemContext = React.useContext(FormItemContext)
  const { getFieldState, formState } = useFormContext()

  const fieldState = getFieldState(fieldContext.name, formState)

  if (!fieldContext) {
    throw new Error("useFormField should be used within <FormField>")
  }

  const { id } = itemContext

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  }
}

type FormItemContextValue = {
  id: string
}

const FormItemContext = React.createContext<FormItemContextValue>(
  {} as FormItemContextValue
)

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Compose React Hook Form Form/FormField/FormItem slots; inject FormValidationProvider for validation messages and keep submission in the caller. */
const FormItem = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => {
  const id = React.useId()
  const itemContextValue = React.useMemo(() => ({ id }), [id])

  return (
    <FormItemContext.Provider value={itemContextValue}>
      <div ref={ref} className={cn("space-y-2", className)} {...props} />
    </FormItemContext.Provider>
  )
})
FormItem.displayName = "FormItem"

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Compose React Hook Form Form/FormField/FormItem slots; inject FormValidationProvider for validation messages and keep submission in the caller. */
const FormLabel = React.forwardRef<
  React.ElementRef<typeof Label>,
  React.ComponentPropsWithoutRef<typeof Label>
>(({ className, ...props }, ref) => {
  const { error, formItemId } = useFormField()

  return (
    <Label
      ref={ref}
      className={cn(error && "text-error-foreground", className)}
      htmlFor={formItemId}
      {...props}
    />
  )
})
FormLabel.displayName = "FormLabel"

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Compose React Hook Form Form/FormField/FormItem slots; inject FormValidationProvider for validation messages and keep submission in the caller. */
const FormControl = React.forwardRef<
  HTMLElement,
  useRender.ComponentProps<"div">
>(({ children, render, ...props }, ref) => {
  const { error, formItemId, formDescriptionId, formMessageId } = useFormField()

  return useRender({
    ref,
    defaultTagName: "div",
    render: render ?? (React.isValidElement(children) ? children : undefined),
    props: {
      id: formItemId,
      "aria-describedby":
        !error
          ? `${formDescriptionId}`
          : `${formDescriptionId} ${formMessageId}`,
      "aria-invalid": !!error,
      ...props,
    },
  })
})
FormControl.displayName = "FormControl"

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Compose React Hook Form Form/FormField/FormItem slots; inject FormValidationProvider for validation messages and keep submission in the caller. */
const FormDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => {
  const { formDescriptionId } = useFormField()

  return (
    <p
      ref={ref}
      id={formDescriptionId}
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
})
FormDescription.displayName = "FormDescription"

/** @aiPurpose Connect caller-owned form state to accessible field slots.
 * @aiUsage Render the current field error through the validation translator or caller-supplied children; provide FormValidationProvider. */
const FormMessage = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, children, ...props }, ref) => {
  const { error, formMessageId } = useFormField()
  const formatMessage = React.useContext(FormValidationContext)
  // The feature layer owns validation key decoding and translation.
  const body = error ? formatMessage(String(error?.message)) : children

  if (!body) {
    return null
  }

  return (
    <p
      ref={ref}
      id={formMessageId}
      className={cn("text-sm font-medium text-error-foreground", className)}
      {...props}
    >
      {body}
    </p>
  )
})
FormMessage.displayName = "FormMessage"

// oxlint-disable project/no-unused-module-exports -- Shadcn/Radix modules intentionally expose optional composition slots.
export {
  useFormField,
  Form,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  FormField,
}
// oxlint-enable project/no-unused-module-exports
