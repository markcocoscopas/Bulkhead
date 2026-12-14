// Shared UI primitives

export function Card({ children, className = '' }) {
  return (
    <div className={`bg-gray-900 border border-gray-700 rounded-xl p-6 ${className}`}>
      {children}
    </div>
  );
}

export function Button({ children, onClick, variant = 'primary', disabled = false, className = '', type = 'button', size = 'md' }) {
  const base = 'inline-flex items-center gap-2 font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-950 disabled:opacity-40 disabled:cursor-not-allowed';
  const sizes = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2 text-sm', lg: 'px-6 py-3 text-base' };
  const variants = {
    primary: 'bg-indigo-600 hover:bg-indigo-500 text-white focus:ring-indigo-500',
    secondary: 'bg-gray-700 hover:bg-gray-600 text-gray-100 focus:ring-gray-500',
    danger: 'bg-red-700 hover:bg-red-600 text-white focus:ring-red-500',
    ghost: 'text-gray-300 hover:text-white hover:bg-gray-800 focus:ring-gray-500',
    wall: 'bg-amber-600 hover:bg-amber-500 text-white focus:ring-amber-500 font-bold',
    success: 'bg-emerald-600 hover:bg-emerald-500 text-white focus:ring-emerald-500',
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
}

export function Input({ label, value, onChange, placeholder = '', required = false, type = 'text', className = '' }) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && <label className="text-sm font-medium text-gray-300">{label}{required && <span className="text-red-400 ml-1">*</span>}</label>}
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
      />
    </div>
  );
}

export function Textarea({ label, value, onChange, placeholder = '', rows = 4, required = false, minLength = 0, className = '', disabled = false }) {
  const tooShort = minLength > 0 && value.length > 0 && value.length < minLength;
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && <label className="text-sm font-medium text-gray-300">{label}{required && <span className="text-red-400 ml-1">*</span>}</label>}
      <textarea
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        required={required}
        disabled={disabled}
        className={`bg-gray-800 border rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-y disabled:opacity-60 disabled:cursor-not-allowed ${tooShort ? 'border-red-500' : 'border-gray-600'}`}
      />
      {minLength > 0 && (
        <div className="flex justify-between text-xs">
          <span className={tooShort ? 'text-red-400' : 'text-gray-500'}>{tooShort ? `Minimum ${minLength} characters required` : ''}</span>
          <span className="text-gray-500">{value.length} chars</span>
        </div>
      )}
    </div>
  );
}

export function Select({ label, value, onChange, options, className = '' }) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && <label className="text-sm font-medium text-gray-300">{label}</label>}
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

export function Badge({ children, color = 'gray' }) {
  const colors = {
    gray: 'bg-gray-700 text-gray-300',
    green: 'bg-emerald-900/60 text-emerald-300',
    red: 'bg-red-900/60 text-red-300',
    amber: 'bg-amber-900/60 text-amber-300',
    blue: 'bg-blue-900/60 text-blue-300',
    purple: 'bg-purple-900/60 text-purple-300',
  };
  return <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${colors[color]}`}>{children}</span>;
}

export function Alert({ children, type = 'info' }) {
  const types = {
    info: 'bg-blue-950 border-blue-700 text-blue-200',
    warn: 'bg-amber-950 border-amber-700 text-amber-200',
    error: 'bg-red-950 border-red-700 text-red-200',
    success: 'bg-emerald-950 border-emerald-700 text-emerald-200',
  };
  return (
    <div className={`border rounded-lg px-4 py-3 text-sm ${types[type]}`}>
      {children}
    </div>
  );
}

export function StepHeader({ number, title, locked, stage }) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${locked ? 'bg-gray-600 text-gray-400' : stage === 1 ? 'bg-indigo-600 text-white' : 'bg-violet-600 text-white'}`}>
        {locked ? '✓' : number}
      </div>
      <div>
        <h2 className="text-xl font-semibold text-white">{title}</h2>
        {locked && <p className="text-xs text-gray-400 mt-0.5">Locked</p>}
      </div>
    </div>
  );
}

export const SCORE_COLORS = {
  CC: 'bg-emerald-700 text-white',
  C: 'bg-emerald-900/70 text-emerald-300',
  N: 'bg-gray-700 text-gray-300',
  I: 'bg-orange-800/70 text-orange-200',
  II: 'bg-red-800 text-white',
};

export const SCORES = ['CC', 'C', 'N', 'I', 'II'];

export const SCORE_DESCRIPTIONS = {
  CC: 'Consistent / Confirmed',
  C: 'Consistent',
  N: 'Neutral / Not applicable',
  I: 'Inconsistent',
  II: 'Very Inconsistent',
};
