import { DateTime } from "luxon";

import tandoorApi from "./api";
import tandoorFields from "./fields";
import summary from "./summary";

import getServiceWidget from "utils/config/service-helpers";

export default async function tandoorProxyHandler(req, res) {
  const { group, service, index } = req.query;
  const widget = await getServiceWidget(group, service, index);
  if (!widget?.url || !widget.key) return res.status(400).json({ error: "Tandoor requires a URL and key" });

  const fields = tandoorFields(widget);
  if (!fields.length) return res.status(400).json({ error: "No supported Tandoor fields" });
  const now = DateTime.now().setZone(widget.timezone ?? "local");
  if (!now.isValid) return res.status(400).json({ error: "Invalid Tandoor timezone" });

  try {
    const data = await summary(tandoorApi(widget), fields, now, widget.mealTypes);
    return res.status(200).json(data);
  } catch (error) {
    const status = error.status >= 400 && error.status < 600 ? error.status : 502;
    return res.status(status).json({ error: { message: `Tandoor request failed (HTTP ${status})` } });
  }
}
