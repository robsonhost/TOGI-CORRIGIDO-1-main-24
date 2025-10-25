import React, { useState, useEffect, useContext } from "react";
import { useHistory } from "react-router-dom";
import QRCode from "react-qr-code";
import { SuccessContent, Total } from "./style";
import { CopyToClipboard } from "react-copy-to-clipboard";
import { FaCopy, FaCheckCircle } from "react-icons/fa";
import { socketConnection } from "../../../services/socket";
import { useDate } from "../../../hooks/useDate";
import { toast } from "react-toastify";
import { AuthContext } from "../../../context/Auth/AuthContext";

// Material-UI button
import { Button } from "@material-ui/core";
// opcional: ícone do MP
import { FaMoneyBillWave } from "react-icons/fa";

function CheckoutSuccess({ pix, qrcode, mercadopagoURL }) {
  const pixString = qrcode?.qrcode || qrcode?.imagemQrcode || ""; // depende de como a lib retorna
  const [copied, setCopied] = useState(false);
  const history = useHistory();
  const { user } = useContext(AuthContext);
  const { dateToClient } = useDate();

  useEffect(() => {
    if (!user?.id) return;
    const companyId = user.companyId;
    const socket = socketConnection({ companyId, userId: user.id });

    socket.on(`company-${companyId}-payment`, (data) => {
      if (data.action === "CONCLUIDA") {
        toast.success(
          `Sua licença foi renovada até ${dateToClient(data.company.dueDate)}!`,
        );
        setTimeout(() => {
          history.push("/tickets");
        }, 5000);
      }
    });

    return () => socket.disconnect();
  }, [history, user, dateToClient]);

  const handleCopyQR = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 1000);
  };

  const hasPix = !!pixString;
  const hasMp = !!mercadopagoURL;

  return (
    <>
      {pix?.valor?.original && (
        <Total>
          <span>TOTAL</span>
          <strong>
            R$
            {Number(pix.valor.original).toLocaleString("pt-BR", {
              minimumFractionDigits: 2,
            })}
          </strong>
        </Total>
      )}

      <SuccessContent>
        {/* Se tiver PIX */}
        {hasPix && (
          <>
            <QRCode value={pixString} />
            <CopyToClipboard text={pixString} onCopy={handleCopyQR}>
              <button className="copy-button" type="button">
                {copied ? (
                  <>
                    <span>Copiado</span>
                    <FaCheckCircle size={18} />
                  </>
                ) : (
                  <>
                    <span>Copiar código QR</span>
                    <FaCopy size={18} />
                  </>
                )}
              </button>
            </CopyToClipboard>
            <span>
              Para finalizar, basta realizar o pagamento escaneando ou colando o
              código Pix acima :)
            </span>

            {hasMp && (
              <>
                <hr style={{ width: "100%", margin: "24px 0" }} />
                <Button
                  variant="contained"
                  color="primary"
                  size="large"
                  component="a"
                  href={mercadopagoURL}
                  target="_blank"
                  rel="noopener noreferrer"
                  startIcon={<FaMoneyBillWave />}
                  style={{ backgroundColor: "#009ee3" }} // cor do MP
                >
                  Prefere pagar com Mercado Pago?
                </Button>
              </>
            )}
          </>
        )}

        {/* Se NÃO tiver PIX, mas tiver Mercado Pago */}
        {!hasPix && hasMp && (
          <>
            <Button
              variant="contained"
              color="primary"
              size="large"
              component="a"
              href={mercadopagoURL}
              target="_blank"
              rel="noopener noreferrer"
              startIcon={<FaMoneyBillWave />}
              style={{ backgroundColor: "#009ee3" }}
            >
              Pagar com Mercado Pago
            </Button>
            <span style={{ marginTop: 12 }}>
              Clique no botão acima para concluir o pagamento via Mercado Pago.
            </span>
          </>
        )}

        {/* Se não tiver nada */}
        {!hasPix && !hasMp && (
          <span>Não foi possível gerar PIX nem link do Mercado Pago.</span>
        )}
      </SuccessContent>
    </>
  );
}

export default CheckoutSuccess;
