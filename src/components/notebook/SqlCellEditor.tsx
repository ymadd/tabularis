import { SqlEditorWrapper } from "../ui/SqlEditorWrapper";
import { useSettings } from "../../hooks/useSettings";
import { useDatabase } from "../../hooks/useDatabase";
import { NotebookAiButtons } from "./NotebookAiButtons";

interface SqlCellEditorProps {
  cellId: string;
  content: string;
  onContentChange: (content: string) => void;
  onRun: () => void;
  connectionId: string;
  schema?: string;
}

export function SqlCellEditor({
  cellId,
  content,
  onContentChange,
  onRun,
  connectionId,
  schema,
}: SqlCellEditorProps) {
  const { settings } = useSettings();
  const { activeDriver } = useDatabase();

  return (
    <div className="h-[150px] relative">
      <SqlEditorWrapper
        height="100%"
        initialValue={content}
        driver={activeDriver}
        onChange={onContentChange}
        onRun={onRun}
        editorKey={`notebook-${cellId}`}
        options={{
          padding: { top: 8, bottom: 8 },
          lineNumbers: "off",
          scrollbar: { alwaysConsumeMouseWheel: false },
        }}
      />
      {settings.aiEnabled && (
        <NotebookAiButtons
          content={content}
          onInsert={onContentChange}
          connectionId={connectionId}
          schema={schema}
        />
      )}
    </div>
  );
}
