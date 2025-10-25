import { Request, Response } from "express";
import * as Yup from "yup";
import Gerencianet from "gn-api-sdk-typescript";
import AppError from "../errors/AppError";

import options from "../config/Gn";
import Company from "../models/Company";
import Invoices from "../models/Invoices";
import { getIO } from "../libs/socket";
import Plan from "../models/Plan";
import Setting from "../models/Setting";
import fs from "fs";

// Mercado Pago
// eslint-disable-next-line @typescript-eslint/no-var-requires
const mercadopago: any = require("mercadopago");

// ------------------------------------------------
// LIST
// ------------------------------------------------
export const index = async (req: Request, res: Response): Promise<Response> => {
  const gerencianet = new Gerencianet(options);
  return res.json(await gerencianet.getSubscriptions());
};

// ------------------------------------------------
// CREATE SUBSCRIPTION
// ------------------------------------------------
export const createSubscription = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const { companyId } = req.user;

  const schema = Yup.object().shape({
    price: Yup.string().required(),
    users: Yup.string().required(),
    plan: Yup.string().required(),
    invoiceId: Yup.string().required(),
  });

  if (!(await schema.isValid(req.body)))
    throw new AppError("Validation fails", 400);

  const company = await Company.findByPk(companyId);
  if (!company) throw new AppError("Company not found", 404);

  const plan = await Plan.findByPk(company.planId);
  if (!plan) throw new AppError("Plan not found", 404);

  const { invoiceId, price } = req.body;
  const valorNumber = Number(String(price).replace(",", "."));
  if (isNaN(valorNumber) || valorNumber <= 0)
    throw new AppError("Preço inválido", 400);

  // -------- MERCADO PAGO --------
  let mercadopagoURL: string | null = null;
  try {
    const mpSetting = await Setting.findOne({
      where: { companyId: 1, key: "mpaccesstoken" },
    });
    const MP_TOKEN = (
      mpSetting?.value?.trim() ||
      process.env.MP_ACCESS_TOKEN ||
      ""
    ).trim();
    if (MP_TOKEN) {
      mercadopago.configure({ access_token: MP_TOKEN });

      const preference = {
        external_reference: String(invoiceId),
        notification_url: String(process.env.MP_NOTIFICATION_URL || ""),
        items: [
          {
            title: `#Fatura:${invoiceId}`,
            unit_price: valorNumber,
            quantity: 1,
          },
        ],
      };

      const resp = await mercadopago.preferences.create(preference);
      mercadopagoURL =
        resp?.body?.init_point || resp?.body?.sandbox_init_point || null;
      console.log(
        "MP preference OK?",
        mercadopagoURL ? "YES" : "NO",
        "invoice:",
        invoiceId,
      );
    } else {
      console.warn("MP token inexistente");
    }
  } catch (e) {
    console.error("Mercado Pago erro:", e);
  }

  // -------- PIX opcional --------
  let pix: any = null;
  let qrcode: any = null;

  const chavePix = process.env.GERENCIANET_PIX_KEY;
  const pixCertPath = (options as any)?.pix_cert; // config/Gn.ts
  const canUsePix = !!chavePix && !!pixCertPath && fs.existsSync(pixCertPath);

  if (canUsePix) {
    try {
      const gerencianet = new Gerencianet(options);

      const priceOriginal = Number(plan.amount).toFixed(2);

      const body: any = {
        calendario: { expiracao: 3600 },
        valor: { original: priceOriginal },
        chave: chavePix,
        solicitacaoPagador: `#Fatura:${invoiceId}`,
      };

      // Só envia 'devedor' se o doc for válido
      const rawDoc = (company.document || "").replace(/\D/g, "");
      if (rawDoc.length === 11) {
        body.devedor = { nome: company.name, cpf: rawDoc };
      } else if (rawDoc.length === 14) {
        body.devedor = { nome: company.name, cnpj: rawDoc };
      }

      pix = await gerencianet.pixCreateImmediateCharge(null, body);
      qrcode = await gerencianet.pixGenerateQRCode({ id: pix.loc.id });
    } catch (err) {
      console.error("PIX - erro:", err);
      pix = null;
      qrcode = null;
    }
  } else {
    console.log("PIX desabilitado: faltam chave/certificado.");
  }

  return res.json({ mercadopagoURL, pix, qrcode });
};

// ------------------------------------------------
// WEBHOOKS GERENCIANET
// ------------------------------------------------
export const createWebhook = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const schema = Yup.object().shape({
    chave: Yup.string().required(),
    url: Yup.string().required(),
  });

  try {
    await schema.validate(req.body);
  } catch {
    throw new AppError("Validation fails", 400);
  }

  const { chave, url } = req.body;

  try {
    const gerencianet = new Gerencianet(options);
    const create = await gerencianet.pixConfigWebhook(
      { chave },
      { webhookUrl: url },
    );
    return res.json(create);
  } catch (err) {
    console.error("Erro createWebhook:", err);
    return res.status(500).json({ error: true });
  }
};

export const deleteWebhook = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const schema = Yup.object().shape({
    chave: Yup.string().required(),
  });

  try {
    await schema.validate(req.body);
  } catch {
    throw new AppError("Validation fails", 400);
  }

  const { chave } = req.body;

  try {
    const gerencianet = new Gerencianet(options);
    const del = await gerencianet.pixDeleteWebhook({ chave });
    return res.json(del);
  } catch (err) {
    console.error("Erro deleteWebhook:", err);
    return res.status(500).json({ error: true });
  }
};

export const webhook = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const { evento } = req.body;

  if (evento === "teste_webhook") {
    return res.json({ ok: true });
  }

  if (req.body.pix) {
    const gerencianet = new Gerencianet(options);

    for (const p of req.body.pix as any[]) {
      try {
        const detalhe = await gerencianet.pixDetailCharge({ txid: p.txid });

        if (detalhe.status === "CONCLUIDA") {
          const invoiceID = detalhe.solicitacaoPagador.replace("#Fatura:", "");
          const invoices = await Invoices.findByPk(invoiceID);
          if (!invoices) continue;

          const comp = await Company.findByPk(invoices.companyId);
          if (!comp) continue;

          const expiresAt = new Date(comp.dueDate);
          expiresAt.setDate(expiresAt.getDate() + 30);

          await comp.update({ dueDate: expiresAt.toISOString().split("T")[0] });
          await invoices.update({ status: "paid", txid: p.txid });

          const io = getIO();
          io.emit(`company-${comp.id}-payment`, {
            action: detalhe.status,
            company: comp,
          });
        }
      } catch (err) {
        console.error("Erro webhook pix loop:", err);
      }
    }
  }

  return res.json({ ok: true });
};

// ------------------------------------------------
// WEBHOOK MERCADO PAGO
// ------------------------------------------------
export const mercadopagowebhook = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  let key_MP: string | null = null;
  try {
    key_MP =
      (await Setting.findOne({ where: { companyId: 1, key: "mpaccesstoken" } }))
        ?.value ||
      process.env.MP_ACCESS_TOKEN ||
      null;
  } catch {
    // ignore
  }

  if (key_MP) mercadopago.configure({ access_token: key_MP });

  if (req.body.action === "payment.updated") {
    try {
      const payment = await mercadopago.payment.get(req.body.data.id);

      if (!payment.body.transaction_details?.transaction_id) {
        res.status(200).end();
        return res;
      }

      const invoices = await Invoices.findByPk(payment.body.external_reference);
      if (invoices && invoices.status !== "paid") {
        const comp = await Company.findByPk(invoices.companyId);

        if (comp) {
          const expiresAt = new Date(comp.dueDate);
          expiresAt.setDate(expiresAt.getDate() + 30);
          await comp.update({ dueDate: expiresAt.toISOString().split("T")[0] });
        }

        await invoices.update({
          txid: payment.body.transaction_details.transaction_id,
          status: "paid",
        });

        if (comp) {
          const io = getIO();
          io.emit(`company-${comp.id}-payment`, {
            action: "CONCLUIDA",
            company: comp,
          });
        }
      }

      return res.status(200).json(payment.body);
    } catch (err) {
      console.error("Erro ao tentar ler o pagamento:", err);
      return res.status(500).json({ error: "Erro ao identificar o pagamento" });
    }
  }

  res.status(200).end();
  return res;
};

// ------------------------------------------------
// Exports (garante agrupamento)
// ------------------------------------------------
export default {
  index,
  createSubscription,
  createWebhook,
  deleteWebhook,
  webhook,
  mercadopagowebhook,
};