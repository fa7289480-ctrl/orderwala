import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Home } from 'lucide-react';
import { BrandLogo } from '../components/shared/BrandLogo';
import { EASE_OUT } from '../components/shared/MotionPrimitives';
import { useAuth } from '../context/AuthContext';
import { roleHomePath } from '../lib/routes';

export const NotFoundPage: React.FC = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const reduced = useReducedMotion();

  const homeTarget = profile && profile.active ? roleHomePath(profile.role) : '/login';
  const homeLabel = profile && profile.active ? 'Back to your home page' : 'Go to sign in';

  return (
    <div className="min-h-dvh bg-cream text-ink flex items-center justify-center">
      <div className="container-staff py-8 flex justify-center">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.2, ease: EASE_OUT }}
          className="max-w-[480px] w-full bg-card border border-hairline rounded-[6px] p-6 md:p-8 space-y-6 text-center"
        >
          <div className="flex justify-center">
            <BrandLogo />
          </div>
          <div className="pt-3 border-t border-dashed border-hairline space-y-2">
            <div className="font-display text-4xl font-semibold text-carrot tabular-nums">404</div>
            <h1 className="font-display text-xl font-semibold text-ink">Page not found</h1>
            <p className="text-sm text-muted">
              The page you tried to open does not exist or may have moved.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="btn-secondary w-full sm:w-auto"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              Go back
            </button>
            <Link to={homeTarget} className="btn-primary w-full sm:w-auto">
              <Home className="w-4 h-4 shrink-0" />
              {homeLabel}
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
