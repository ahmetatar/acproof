# Design system

<!-- Once approved (fw design approve), this file, tokens.json and the generated code are locked.
     Every feature builds on them; only a human changes them (fw design reopen). -->

## Intent

<What the product should feel like and for whom: brand, tone, references the human named, accessibility target,
light and dark mode. In the human's words.>

## Outputs

<!-- - <target>: `<folder>`. fw design build writes the target's code there from tokens.json.
     Targets: swiftui (DesignTokens.swift), css (tokens.css). -->
{{outputs}}

## Contrast

<!-- - `<text color token>` on `<surface color token>`: <minimum WCAG ratio>, checked in light and dark mode.
     4.5 for body text, 3 for large text, icons and borders that carry meaning. -->
- `color.text.primary` on `color.surface.base`: 4.5
- `color.text.secondary` on `color.surface.base`: 4.5
- `color.text.primary` on `color.surface.raised`: 4.5
- `color.text.on-accent` on `color.accent.default`: 4.5
- `color.feedback.danger` on `color.surface.base`: 4.5

## Forbidden

<!-- - `<glob>` `<regex>`: <why>. Raw values the code must not use; fw design lint fails on each match, line by line.
     It skips the design system's own files and ## Allowed. -->
{{forbidden}}

## Allowed

<!-- - `<glob>`: <why>. Files the Forbidden list skips (third-party code, a generated client); or —. -->
- —
