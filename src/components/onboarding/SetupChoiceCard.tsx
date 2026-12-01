import { ArrowRight, Check, Rocket, Sparkles, UserRound } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { setupHelpUrl } from "@/lib/trialBumps";

interface Props {
  onSelf: () => void;
}

/** Escolha no fim do tour: configurar sozinho ou pedir setup feito pela equipe Wiize. */
export function SetupChoiceCard({ onSelf }: Props) {
  return (
    <div className="relative text-left">
      <div className="text-center">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary mb-3">
          <Sparkles size={12} /> Tour concluído
        </div>
        <h3 className="text-2xl sm:text-3xl font-bold text-foreground mb-2 leading-tight">
          Como você quer deixar sua conta pronta?
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed mb-6">
          Você pode seguir o passo a passo sozinho ou deixar nossa equipe configurar tudo para você.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onSelf}
          className="group flex flex-col rounded-card border border-border bg-card p-4 text-left transition-all hover:border-primary/50 hover:-translate-y-0.5"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-card bg-primary/10 text-primary mb-3">
            <UserRound size={20} />
          </div>
          <p className="font-bold text-foreground">Vou configurar sozinho</p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed flex-1">
            Siga o próximo passo e conecte seu WhatsApp. Leva poucos minutos.
          </p>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
            Continuar sozinho <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </button>

        <a
          href={setupHelpUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative flex flex-col rounded-card border-2 border-primary/60 bg-primary/5 p-4 text-left transition-all hover:-translate-y-0.5"
        >
          <span className="absolute -top-2.5 right-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
            Mais prático
          </span>
          <div className="flex h-11 w-11 items-center justify-center rounded-card bg-primary text-primary-foreground mb-3">
            <Rocket size={20} />
          </div>
          <p className="font-bold text-foreground">Quero que a Wiize configure</p>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground flex-1">
            {["Migração do seu sistema atual", "Atendimento e fluxos configurados", "Tudo pronto, é só usar"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check size={12} className="text-primary shrink-0" /> {t}
              </li>
            ))}
          </ul>
          <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
            <FaWhatsapp size={16} /> Pedir orçamento de setup
          </span>
        </a>
      </div>
    </div>
  );
}
