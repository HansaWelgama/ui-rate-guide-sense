import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function HistoryPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>History</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Later: store and display previous runs (optional requirement).
      </CardContent>
    </Card>
  );
}
