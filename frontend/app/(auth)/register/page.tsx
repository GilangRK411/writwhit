import { Logo } from "@/components/landing/logo";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RegisterForm } from "@/components/auth/register-form";

export default function RegisterPage() {
  return (
    <Card className="w-full max-w-md shadow-lg border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
      <CardHeader className="text-center space-y-4">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <div className="space-y-1">
          <CardTitle className="text-2xl">Create your account</CardTitle>
          <CardDescription className="text-base">
            Join thousands of writers and readers
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <RegisterForm />
      </CardContent>
    </Card>
  );
}
