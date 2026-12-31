import classNames from "classnames";
import Block from "components/services/widget/block";
import Container from "components/services/widget/container";
import { useTranslation } from "next-i18next/pages";

import tandoorFields from "./fields";

import useWidgetAPI from "utils/proxy/use-widget-api";

export default function Component({ service }) {
  const { t, i18n } = useTranslation();
  const { widget } = service;
  const fields = tandoorFields(widget);
  const { data, error } = useWidgetAPI(widget, undefined, undefined, { refreshInterval: 5 * 60 * 1000 });

  function valueFor(field) {
    if (!data) return undefined;
    const value = data[field];
    if (typeof value !== "number") {
      return value ? (
        <span className="line-clamp-2 [overflow-wrap:anywhere]" title={value}>
          {value}
        </span>
      ) : (
        "—"
      );
    }
    if (field === "storage")
      return new Intl.NumberFormat(i18n.language, { style: "unit", unit: "megabyte", maximumFractionDigits: 2 }).format(
        value,
      );
    return t("common.number", { value });
  }

  return (
    <div
      className={classNames(
        "max-[375px]:[overflow-wrap:anywhere] max-[375px]:[&_.service-block]:min-w-0",
        fields.length === 4 && "max-[375px]:[&_.service-container]:grid max-[375px]:[&_.service-container]:grid-cols-2",
      )}
    >
      <Container service={{ ...service, widget: { ...widget, fields } }} error={error}>
        {fields.map((field) => (
          <Block
            key={field}
            field={`tandoor.${field}`}
            label={field === "today" && data?.isSuggestion ? "tandoor.suggestion" : `tandoor.${field}`}
            value={valueFor(field)}
          />
        ))}
      </Container>
    </div>
  );
}
