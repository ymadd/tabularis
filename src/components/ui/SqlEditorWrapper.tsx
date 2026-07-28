import React, { useRef, useCallback, useEffect } from "react";
import MonacoEditor, { type OnMount, type BeforeMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import { useTheme } from "../../hooks/useTheme";
import { loadMonacoTheme } from "../../themes/themeUtils";
import { readText } from "@tauri-apps/plugin-clipboard-manager";
import { useSettings } from "../../hooks/useSettings";
import { getFontCSS } from "../../utils/settings";
import { formatSql, FORMAT_SQL_ACTION_ID } from "../../utils/sqlFormat";

interface SqlEditorWrapperProps {
  initialValue: string;
  onChange: (value: string) => void;
  onRun: () => void;
  onMount?: OnMount;
  height?: string | number;
  options?: React.ComponentProps<typeof MonacoEditor>['options'];
  editorKey?: string;
  /** Active driver id (e.g. "mysql", "postgres", "sqlite") used to pick the SQL dialect for formatting. */
  driver?: string | null;
  /**
   * Whether to register the "Format SQL" action. Defaults to true.
   * Set false for procedural SQL (trigger bodies, stored routines) where
   * sql-formatter mangles BEGIN/END blocks and DELIMITER statements.
   */
  formatEnabled?: boolean;
}

// Internal component that resets when key changes
const SqlEditorInternal = ({
  initialValue,
  onChange,
  onRun,
  onMount,
  height = "100%",
  options,
  driver,
  formatEnabled = true,
}: SqlEditorWrapperProps & { editorKey: string }) => {
  const updateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  const driverRef = useRef(driver);
  driverRef.current = driver;
  const { currentTheme, allThemes } = useTheme();
  const { settings } = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const editorTheme = settings.editorTheme
    ? (allThemes.find((t) => t.id === settings.editorTheme) ?? currentTheme)
    : currentTheme;

  // Dispose editor on unmount to prevent "domNode" errors from ResizeObserver
  // firing after the DOM container is removed (e.g., cell deletion/movement)
  useEffect(() => {
    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
      editorRef.current?.dispose();
      editorRef.current = null;
      monacoRef.current = null;
    };
  }, []);

  // Sync editor value only when initialValue changes externally (e.g., tab switch)
  // Preserve cursor position to avoid jumping to start during debounced updates
  useEffect(() => {
    const editor = editorRef.current;
    if (editor && initialValue !== editor.getValue()) {
      const position = editor.getPosition();
      const selections = editor.getSelections();
      editor.setValue(initialValue);
      if (position) editor.setPosition(position);
      if (selections && selections.length > 0) editor.setSelections(selections);
    }
  }, [initialValue]);

  // Update Monaco theme when theme changes
  useEffect(() => {
    if (editorRef.current && monacoRef.current) {
      loadMonacoTheme(editorTheme, monacoRef.current);
    }
  }, [editorTheme]);

    const handleChange = useCallback(
      (val: string | undefined) => {
        const newValue = val || "";

        if (updateTimeoutRef.current) {
          clearTimeout(updateTimeoutRef.current);
        }

        updateTimeoutRef.current = setTimeout(() => {
          onChange(newValue);
        }, 300);
      },
      [onChange]
    );

    const handleBeforeMount: BeforeMount = (monaco) => {
      // Load Monaco theme before editor is created
      loadMonacoTheme(editorTheme, monaco);
    };

    const tauriPaste = async (ed: Monaco.editor.ICodeEditor) => {
      try {
        const text = await readText();
        const selections = ed.getSelections();
        if (selections && selections.length > 0 && text) {
          const lines = text.split('\n');
          const edits = selections.map((sel, i) => ({
            range: sel,
            text: lines.length === selections.length ? lines[i] : text,
            forceMoveMarkers: true
          }));
          ed.executeEdits('paste', edits);
          ed.pushUndoStop();
        }
      } catch (err) {
        console.error('Failed to read clipboard:', err);
      }
    };

    const handleEditorMount: OnMount = (editor, monaco) => {
      editorRef.current = editor;
      monacoRef.current = monaco;

      // Register custom Paste action using Tauri clipboard API
      editor.addAction({
        id: 'tauri.clipboardPaste',
        label: 'Paste',
        contextMenuGroupId: '9_cutcopypaste',
        contextMenuOrder: 2,
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV],
        run: tauriPaste,
      });

      // Remove the built-in Paste from context menu (doesn't work in Tauri)
      const contextMenuContrib = editor.getContribution('editor.contrib.contextmenu');
      if (contextMenuContrib) {
        const contrib = contextMenuContrib as unknown as Record<string, unknown>;
        const orig = contrib._getMenuActions;
        if (typeof orig === 'function') {
          contrib._getMenuActions = function (...args: unknown[]) {
            const actions: { id?: string }[] = (orig as (...a: unknown[]) => { id?: string }[]).apply(this, args);
            return actions.filter((a) => a.id !== 'editor.action.clipboardPasteAction');
          };
        }
      }

      // Bind Ctrl+Enter to Run — use ref so the closure never goes stale
      editor.addCommand(
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
        () => {
          onRunRef.current();
        }
      );

      // Register SQL format action — bound to Shift+Alt+F (and Shift+Cmd+F on mac).
      // Skipped for procedural SQL editors (trigger bodies, routines) via formatEnabled.
      if (formatEnabled) {
        editor.addAction({
          id: FORMAT_SQL_ACTION_ID,
          label: 'Format SQL',
          contextMenuGroupId: '1_modification',
          contextMenuOrder: 1.5,
          // Don't expose/format in read-only editors (e.g. definition tabs).
          precondition: '!editorReadonly',
          keybindings: [
            monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF,
            monaco.KeyMod.Shift | monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF,
          ],
          run: (ed) => {
            const original = ed.getValue();
            if (!original.trim()) return;
            let formatted: string;
            try {
              formatted = formatSql(original, {
                driver: driverRef.current ?? null,
                tabWidth: settingsRef.current.editorTabSize ?? 2,
              });
            } catch (err) {
              console.error('SQL formatting failed:', err);
              return;
            }
            if (formatted === original) return;
            const model = ed.getModel();
            if (!model) return;
            // Undo stop before + after so a single undo reverts the whole format,
            // separate from the user's prior keystrokes.
            ed.pushUndoStop();
            ed.executeEdits(FORMAT_SQL_ACTION_ID, [
              { range: model.getFullModelRange(), text: formatted, forceMoveMarkers: true },
            ]);
            ed.pushUndoStop();
          },
        });
      }

      if (onMount) onMount(editor, monaco);
    };

    return (
      <MonacoEditor
        height={height}
        defaultLanguage="sql"
        theme={editorTheme.id}
        defaultValue={initialValue}
        onChange={handleChange}
        beforeMount={handleBeforeMount}
        onMount={handleEditorMount}
        options={{
          minimap: { enabled: false },
          fontSize: settings.editorFontSize ?? 14,
          fontFamily: getFontCSS(settings.editorFontFamily ?? "JetBrains Mono"),
          lineHeight: settings.editorLineHeight ?? 1.5,
          tabSize: settings.editorTabSize ?? 2,
          wordWrap: (settings.editorWordWrap ?? true) ? 'on' : 'off',
          lineNumbers: (settings.editorShowLineNumbers ?? true) ? 'on' : 'off',
          padding: { top: 16, bottom: 32 },
          scrollBeyondLastLine: false,
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          overviewRulerBorder: false,
          scrollbar: {
            vertical: 'auto',
            horizontal: 'auto',
            verticalScrollbarSize: 8,
            horizontalScrollbarSize: 8,
          },
          acceptSuggestionOnEnter: (settings.editorAcceptSuggestionOnEnter ?? true) ? 'smart' : 'off',
          multiCursorModifier: 'ctrlCmd',
          automaticLayout: true,
          ...options
        }}
      />
    );
};

export const SqlEditorWrapper = React.memo((props: SqlEditorWrapperProps) => {
  // Use editorKey to control when component remounts (only on tab switch)
  return <SqlEditorInternal key={props.editorKey || "default"} editorKey={props.editorKey || "default"} {...props} />;
});
