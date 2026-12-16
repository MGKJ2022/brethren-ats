export const metadata = {
  title: "Brethren International Resource Staffing Inc.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "Inter, system-ui, sans-serif", background: "#f5f7fa" }}>
        {children}
      </body>
    </html>
  );
}
