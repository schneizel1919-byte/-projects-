const Spinner = ({ size = 22, color = 'var(--accent-color)' }) => {
  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        border: `2px solid var(--gray-border-strong)`,
        borderTopColor: color,
        borderRadius: '50%',
        animation: 'spin 0.85s linear infinite',
        margin: '0 auto',
      }}
    />
  );
};

export default Spinner;
