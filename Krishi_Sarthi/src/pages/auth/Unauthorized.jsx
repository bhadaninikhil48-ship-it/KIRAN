import { useContext } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AuthContext } from "../../context/AuthContext";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { translateRole } from "../../utils/translationHelpers";

export function Unauthorized() {
  const { t } = useTranslation();
  const { user } = useContext(AuthContext);

  const getDashboardPath = () => {
    if (user?.role === "buyer") return "/buyer/dashboard";
    if (user?.role === "fpo") return "/fpo/dashboard";
    return "/";
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-8 text-center border-gray-200 shadow-xl rounded-2xl">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-4 border border-red-100">
          <ShieldAlert size={32} />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">
          {t("auth.unauthorized_title", "Access Restricted")}
        </h1>
        <p className="mt-2 text-sm text-gray-600 leading-relaxed">
          {t("auth.unauthorized_desc", "You do not have permission to view this section of the platform with your current account role")} (
          <span className="font-semibold text-gray-900 capitalize">
            {translateRole(user?.role || "Guest", t)}
          </span>).
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <Link to={getDashboardPath()}>
            <Button variant="primary" className="w-full font-semibold" icon={ArrowLeft}>
              {t("auth.return_home", "Return to Dashboard")}
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

export default Unauthorized;
