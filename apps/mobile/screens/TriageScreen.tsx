import { useEffect, useState } from "react";
import { View } from "react-native";
import type { Answer, Question, Session } from "@brvital/contracts";
import { Button, Copy, OptionPill, Progress, Title, styles } from "../ui";

// Opções que não combinam com as demais em perguntas de múltipla escolha.
const exclusive = ["nenhuma", "desconhecido"];

export function TriageScreen({
  session,
  question,
  editing,
  canGoBack,
  busy,
  onAnswer,
  onBack,
  onKeep,
  onRetry,
}: {
  session: Session;
  question: Question | null | undefined;
  editing: boolean;
  canGoBack: boolean;
  busy: boolean;
  onAnswer: (value: Answer) => void;
  onBack: () => void;
  onKeep: () => void;
  onRetry: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => setSelected([]), [question?.id]);
  if (!question)
    return (
      <>
        <Copy>Não foi possível obter a próxima pergunta.</Copy>
        <Button disabled={busy} onPress={onRetry}>
          Tentar de novo
        </Button>
      </>
    );
  const toggle = (value: string) =>
    setSelected((previous) =>
      previous.includes(value)
        ? previous.filter((item) => item !== value)
        : exclusive.includes(value)
          ? [value]
          : [...previous.filter((item) => !exclusive.includes(item)), value],
    );
  return (
    <>
      <Progress
        answered={session.progress.answered}
        total={session.progress.total}
      />
      <Title question>{question.text}</Title>
      {question.multiple && <Copy muted>Marque todas as que se aplicam.</Copy>}
      {editing && (
        <Copy muted>
          Escolha outra resposta para corrigir. As próximas perguntas serão
          recalculadas.
        </Copy>
      )}
      <View style={styles.stack}>
        {question.options.map((option, index) => (
          <OptionPill
            key={option.value}
            mark={String.fromCharCode(97 + index)}
            checkbox={question.multiple}
            selected={selected.includes(option.value)}
            disabled={busy}
            onPress={() =>
              question.multiple ? toggle(option.value) : onAnswer(option.value)
            }
          >
            {option.label}
          </OptionPill>
        ))}
      </View>
      {question.multiple && (
        <Button
          primary
          disabled={busy || !selected.length}
          onPress={() => onAnswer(selected)}
        >
          Continuar
        </Button>
      )}
      {canGoBack && (
        <Button quiet disabled={busy} onPress={onBack}>
          Voltar à pergunta anterior
        </Button>
      )}
      {editing && (
        <Button quiet disabled={busy} onPress={onKeep}>
          Manter respostas e continuar
        </Button>
      )}
    </>
  );
}
